<?php

namespace App\Services;

use App\Models\PenerimaanBarang;
use App\Models\Produk;
use App\Models\TransaksiPenjualan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class GoogleSheetsService
{
    private string $spreadsheetId;
    private string $credentialsPath;
    private string $oauthTokenPath;

    public function __construct()
    {
        $this->spreadsheetId = (string) config('services.google_sheets.spreadsheet_id', env('GOOGLE_SHEETS_SPREADSHEET_ID', ''));
        $this->credentialsPath = (string) config('services.google_sheets.credentials_path', storage_path('app/google-service-account.json'));
        $this->oauthTokenPath = storage_path('app/google-oauth-token.json');
    }

    public function isConfigured(): bool
    {
        return !empty($this->spreadsheetId) && (file_exists($this->oauthTokenPath) || file_exists($this->credentialsPath));
    }

    public function getStatus(): array
    {
        $clientEmail = null;
        if (file_exists($this->credentialsPath)) {
            $json = json_decode((string) file_get_contents($this->credentialsPath), true);
            $clientEmail = $json['client_email'] ?? null;
        }

        return [
            'configured' => $this->isConfigured(),
            'oauth_connected' => file_exists($this->oauthTokenPath),
            'spreadsheet_id' => $this->spreadsheetId,
            'service_account_email' => $clientEmail,
        ];
    }

    public function getOAuthAuthUrl(): string
    {
        $clientId = env('GOOGLE_OAUTH_CLIENT_ID', '');
        $redirectUri = env('GOOGLE_OAUTH_REDIRECT_URI', 'http://127.0.0.1:8000/api/sheets/oauth/callback');
        $params = http_build_query([
            'client_id' => $clientId,
            'redirect_uri' => $redirectUri,
            'response_type' => 'code',
            'scope' => 'https://www.googleapis.com/auth/spreadsheets',
            'access_type' => 'offline',
            'prompt' => 'consent',
        ]);

        return "https://accounts.google.com/o/oauth2/v2/auth?{$params}";
    }

    public function exchangeOAuthCode(string $code): array
    {
        $res = Http::asForm()->timeout(15)->post('https://oauth2.googleapis.com/token', [
            'code' => $code,
            'client_id' => env('GOOGLE_OAUTH_CLIENT_ID', ''),
            'client_secret' => env('GOOGLE_OAUTH_CLIENT_SECRET', ''),
            'redirect_uri' => env('GOOGLE_OAUTH_REDIRECT_URI', 'http://127.0.0.1:8000/api/sheets/oauth/callback'),
            'grant_type' => 'authorization_code',
        ]);

        if (!$res->successful()) {
            return ['ok' => false, 'error' => $res->body()];
        }

        $data = $res->json();
        $data['saved_at'] = time();
        file_put_contents($this->oauthTokenPath, json_encode($data));

        return ['ok' => true];
    }

    public function appendSale(TransaksiPenjualan $trx): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'skipped' => true, 'message' => 'Google Sheets belum dikonfigurasi.'];
        }

        $trx->loadMissing('items.produk', 'pengguna');
        $produkSummary = $trx->items
            ->map(fn ($i) => "{$i->produk?->nama} x{$i->jumlah}")
            ->implode('; ');

        $row = [
            $trx->kode_transaksi,
            $trx->waktu_transaksi?->format('Y-m-d H:i:s') ?? now()->format('Y-m-d H:i:s'),
            $trx->pengguna?->nama ?? 'Kasir',
            $produkSummary,
            $trx->total_item,
            (float) $trx->subtotal,
            (float) $trx->diskon,
            (float) $trx->biaya_admin,
            (float) $trx->total_bayar,
            strtoupper($trx->metode_bayar),
            strtoupper($trx->status_pembayaran ?? 'PAID'),
        ];

        return $this->appendRows('Penjualan!A1', [$row], [
            'No Nota', 'Tanggal', 'Kasir', 'Produk Dibeli', 'Total Item',
            'Subtotal', 'Diskon', 'Biaya QRIS', 'Total Bayar', 'Metode Bayar', 'Status',
        ]);
    }

    public function appendIncomingGoods(PenerimaanBarang $penerimaan): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'skipped' => true, 'message' => 'Google Sheets belum dikonfigurasi.'];
        }

        $penerimaan->loadMissing('items.produk', 'pesananPembelian.pemasok', 'pengguna');
        $rows = [];
        foreach ($penerimaan->items as $item) {
            $rows[] = [
                $penerimaan->kode_penerimaan,
                $penerimaan->pesananPembelian?->kode_po ?? '-',
                $penerimaan->waktu_terima?->format('Y-m-d H:i:s') ?? now()->format('Y-m-d H:i:s'),
                $penerimaan->pesananPembelian?->pemasok?->nama ?? '-',
                $item->produk?->nama ?? '-',
                $item->jumlah_po,
                $item->jumlah_fisik_nota,
                (float) $item->harga_po,
                (float) $item->harga_nota,
                $item->tanggal_kadaluwarsa?->toDateString() ?? '-',
                $item->status_item,
                $penerimaan->status_rekonsiliasi,
            ];
        }

        return $this->appendRows('Barang Masuk!A1', $rows, [
            'Kode Terima', 'No PO', 'Tanggal', 'Supplier', 'Produk',
            'Qty PO', 'Qty Nota/Fisik', 'Harga PO', 'Harga Nota', 'ED Batch', 'Status Item', 'Rekonsiliasi',
        ]);
    }

    public function createSpreadsheet(string $title = 'Otonota — Laporan Penjualan & Stok UMKM'): array
    {
        $token = $this->getAccessToken();
        if (!$token) {
            return ['ok' => false, 'message' => 'Hubungkan Google (OAuth) terlebih dahulu sebelum membuat Spreadsheet.'];
        }

        $res = Http::timeout(15)->withToken($token)->post('https://sheets.googleapis.com/v4/spreadsheets', [
            'properties' => ['title' => $title],
            'sheets' => [
                ['properties' => ['title' => 'Penjualan']],
                ['properties' => ['title' => 'Barang Masuk']],
                ['properties' => ['title' => 'Stok Produk']],
            ],
        ]);

        if (!$res->successful()) {
            return ['ok' => false, 'message' => 'Gagal membuat Spreadsheet: ' . $res->body()];
        }

        $newId = $res->json('spreadsheetId');
        $url = $res->json('spreadsheetUrl');

        $envPath = base_path('.env');
        $env = file_get_contents($envPath);
        if (str_contains($env, 'GOOGLE_SHEETS_SPREADSHEET_ID=')) {
            $env = preg_replace('/^GOOGLE_SHEETS_SPREADSHEET_ID=.*$/m', 'GOOGLE_SHEETS_SPREADSHEET_ID=' . $newId, $env);
        } else {
            $env .= "\nGOOGLE_SHEETS_SPREADSHEET_ID=" . $newId . "\n";
        }
        file_put_contents($envPath, $env);

        $this->spreadsheetId = (string) $newId;
        $syncRes = $this->syncAllStructured();

        return [
            'ok' => true,
            'spreadsheet_id' => $newId,
            'spreadsheet_url' => $url,
            'message' => 'Spreadsheet baru berhasil dibuat & data langsung diekspor!',
            'sync' => $syncRes,
        ];
    }

    public function syncAllStructured(): array
    {
        if (!$this->isConfigured()) {
            return ['ok' => false, 'message' => 'Google Sheets belum dikonfigurasi.'];
        }

        $token = $this->getAccessToken();
        if (!$token) {
            return ['ok' => false, 'message' => 'Gagal mendapatkan access token Google Sheets.'];
        }

        $penjualanRows = [
            ['No Nota', 'Tanggal', 'Kasir', 'Produk Dibeli', 'Total Item', 'Subtotal', 'Diskon', 'Biaya QRIS', 'Total Bayar', 'Metode Bayar', 'Status'],
        ];
        foreach (TransaksiPenjualan::with(['items.produk', 'pengguna'])->orderBy('waktu_transaksi')->get() as $trx) {
            $penjualanRows[] = [
                $trx->kode_transaksi,
                $trx->waktu_transaksi?->format('Y-m-d H:i:s') ?? '',
                $trx->pengguna?->nama ?? '-',
                $trx->items->map(fn ($i) => "{$i->produk?->nama} x{$i->jumlah}")->implode('; '),
                $trx->total_item,
                (float) $trx->subtotal,
                (float) $trx->diskon,
                (float) $trx->biaya_admin,
                (float) $trx->total_bayar,
                strtoupper($trx->metode_bayar),
                strtoupper($trx->status_pembayaran ?? 'PAID'),
            ];
        }

        $stokRows = [
            ['ID Produk', 'Barcode', 'Nama Produk', 'Kategori', 'Stok Tersedia', 'HPP Rata-Rata', 'Harga Jual', 'Margin %'],
        ];
        foreach (Produk::with('batches')->orderBy('id')->get() as $p) {
            $stokRows[] = [
                $p->id,
                $p->kode_barcode,
                $p->nama,
                $p->kategori,
                (int) $p->batches->sum('jumlah_sisa'),
                (float) $p->hpp_rata_rata,
                (float) $p->harga_jual,
                $p->margin_persen,
            ];
        }

        $this->ensureSheetsExist($token, ['Penjualan', 'Barang Masuk', 'Stok Produk']);
        $r1 = $this->putValues($token, 'Penjualan!A1', $penjualanRows);
        $r2 = $this->putValues($token, 'Stok Produk!A1', $stokRows);

        return [
            'ok' => $r1 && $r2,
            'message' => ($r1 && $r2)
                ? 'Data Penjualan & Stok Produk berhasil diekspor terstruktur ke Google Sheets.'
                : 'Sebagian data gagal ditulis ke Google Sheets. Pastikan Sheet sudah di-share ke email Service Account sebagai Editor.',
        ];
    }

    private function appendRows(string $range, array $rows, array $header): array
    {
        $token = $this->getAccessToken();
        if (!$token) {
            return ['ok' => false, 'message' => 'Gagal mendapatkan token OAuth Google.'];
        }

        $sheetName = explode('!', $range)[0];
        $this->ensureSheetsExist($token, [$sheetName]);

        // Cek apakah baris 1 sudah punya header
        $check = Http::timeout(10)->withToken($token)
            ->get("https://sheets.googleapis.com/v4/spreadsheets/{$this->spreadsheetId}/values/{$sheetName}!A1:A1");

        if ($check->successful() && empty($check->json('values'))) {
            $this->putValues($token, "{$sheetName}!A1", [$header]);
        }

        $res = Http::timeout(10)->withToken($token)
            ->post("https://sheets.googleapis.com/v4/spreadsheets/{$this->spreadsheetId}/values/{$range}:append?valueInputOption=USER_ENTERED", [
                'values' => $rows,
            ]);

        return ['ok' => $res->successful(), 'status' => $res->status()];
    }

    private function putValues(string $token, string $range, array $values): bool
    {
        $res = Http::timeout(15)->withToken($token)
            ->put("https://sheets.googleapis.com/v4/spreadsheets/{$this->spreadsheetId}/values/{$range}?valueInputOption=USER_ENTERED", [
                'values' => $values,
            ]);
        return $res->successful();
    }

    private function ensureSheetsExist(string $token, array $titles): void
    {
        $meta = Http::timeout(10)->withToken($token)
            ->get("https://sheets.googleapis.com/v4/spreadsheets/{$this->spreadsheetId}?fields=sheets.properties.title");

        if (!$meta->successful()) {
            return;
        }

        $existing = collect($meta->json('sheets', []))->pluck('properties.title')->all();
        $requests = [];
        foreach ($titles as $t) {
            if (!in_array($t, $existing, true)) {
                $requests[] = ['addSheet' => ['properties' => ['title' => $t]]];
            }
        }

        if (!empty($requests)) {
            Http::timeout(10)->withToken($token)
                ->post("https://sheets.googleapis.com/v4/spreadsheets/{$this->spreadsheetId}:batchUpdate", [
                    'requests' => $requests,
                ]);
        }
    }

    private function getAccessToken(): ?string
    {
        // 1. Prioritaskan OAuth 2.0 User Token (refresh_token)
        if (file_exists($this->oauthTokenPath)) {
            try {
                $tok = json_decode((string) file_get_contents($this->oauthTokenPath), true);
                if (!empty($tok['access_token']) && !empty($tok['saved_at']) && (time() - $tok['saved_at']) < (($tok['expires_in'] ?? 3500) - 60)) {
                    return $tok['access_token'];
                }
                if (!empty($tok['refresh_token'])) {
                    $res = Http::asForm()->timeout(10)->post('https://oauth2.googleapis.com/token', [
                        'client_id' => env('GOOGLE_OAUTH_CLIENT_ID', ''),
                        'client_secret' => env('GOOGLE_OAUTH_CLIENT_SECRET', ''),
                        'refresh_token' => $tok['refresh_token'],
                        'grant_type' => 'refresh_token',
                    ]);
                    if ($res->successful()) {
                        $newTok = array_merge($tok, $res->json(), ['saved_at' => time()]);
                        file_put_contents($this->oauthTokenPath, json_encode($newTok));
                        return $newTok['access_token'] ?? null;
                    }
                }
            } catch (\Throwable $e) {
                Log::warning('GoogleSheets OAuth refresh failed: ' . $e->getMessage());
            }
        }

        // 2. Fallback ke Service Account JSON jika ada
        if (!file_exists($this->credentialsPath)) {
            return null;
        }

        try {
            $creds = json_decode((string) file_get_contents($this->credentialsPath), true);
            if (empty($creds['client_email']) || empty($creds['private_key'])) {
                return null;
            }

            $now = time();
            $header = $this->base64UrlEncode(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
            $claim = $this->base64UrlEncode(json_encode([
                'iss' => $creds['client_email'],
                'scope' => 'https://www.googleapis.com/auth/spreadsheets',
                'aud' => 'https://oauth2.googleapis.com/token',
                'iat' => $now,
                'exp' => $now + 3600,
            ]));

            $signature = '';
            openssl_sign("{$header}.{$claim}", $signature, $creds['private_key'], OPENSSL_ALGO_SHA256);
            $jwt = "{$header}.{$claim}." . $this->base64UrlEncode($signature);

            $res = Http::asForm()->timeout(10)->post('https://oauth2.googleapis.com/token', [
                'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                'assertion' => $jwt,
            ]);

            return $res->successful() ? $res->json('access_token') : null;
        } catch (\Throwable $e) {
            Log::warning('GoogleSheets OAuth failed: ' . $e->getMessage());
            return null;
        }
    }

    private function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }
}
