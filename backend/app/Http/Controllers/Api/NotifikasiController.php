<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\GoogleSheetsService;
use App\Services\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;

class NotifikasiController extends Controller
{
    public function __construct(
        private readonly WhatsAppService $wa,
        private readonly GoogleSheetsService $sheets,
    ) {}

    public function waStatus(): JsonResponse
    {
        return response()->json($this->wa->getSessions());
    }

    public function testWa(Request $request): JsonResponse
    {
        $data = $request->validate([
            'no_wa' => 'required|string|max:30',
            'pesan' => 'required|string|max:1000',
        ]);

        $res = $this->wa->sendText($data['no_wa'], $data['pesan']);
        return response()->json($res, !empty($res['ok']) ? 200 : 502);
    }

    public function testEmail(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => 'required|email',
            'subjek' => 'required|string|max:200',
            'pesan' => 'required|string|max:2000',
        ]);

        try {
            Mail::raw($data['pesan'], function ($mail) use ($data) {
                $mail->to($data['email'])->subject($data['subjek']);
            });
            return response()->json(['ok' => true, 'message' => 'Email berhasil dikirim via Gmail SMTP.']);
        } catch (\Throwable $e) {
            return response()->json(['ok' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function sheetsStatus(): JsonResponse
    {
        return response()->json($this->sheets->getStatus());
    }

    public function saveSheetsConfig(Request $request): JsonResponse
    {
        $data = $request->validate([
            'spreadsheet_id' => 'required|string|max:120',
            'service_account_json' => 'nullable|string',
        ]);

        if (!empty($data['service_account_json'])) {
            $decoded = json_decode($data['service_account_json'], true);
            if (!is_array($decoded) || empty($decoded['client_email']) || empty($decoded['private_key'])) {
                return response()->json(['message' => 'Format JSON Service Account Google tidak valid.'], 422);
            }
            file_put_contents(storage_path('app/google-service-account.json'), $data['service_account_json']);
        }

        // Update .env GOOGLE_SHEETS_SPREADSHEET_ID
        $envPath = base_path('.env');
        $env = file_get_contents($envPath);
        if (str_contains($env, 'GOOGLE_SHEETS_SPREADSHEET_ID=')) {
            $env = preg_replace('/^GOOGLE_SHEETS_SPREADSHEET_ID=.*$/m', 'GOOGLE_SHEETS_SPREADSHEET_ID=' . trim($data['spreadsheet_id']), $env);
        } else {
            $env .= "\nGOOGLE_SHEETS_SPREADSHEET_ID=" . trim($data['spreadsheet_id']) . "\n";
        }
        file_put_contents($envPath, $env);

        return response()->json([
            'ok' => true,
            'message' => 'Konfigurasi Google Sheets tersimpan.',
        ]);
    }

    public function syncSheets(): JsonResponse
    {
        $res = $this->sheets->syncAllStructured();
        return response()->json($res, !empty($res['ok']) ? 200 : 422);
    }

    public function createSpreadsheet(): JsonResponse
    {
        $res = $this->sheets->createSpreadsheet();
        return response()->json($res, !empty($res['ok']) ? 200 : 422);
    }

    public function sheetsOAuthUrl(): JsonResponse
    {
        return response()->json(['url' => $this->sheets->getOAuthAuthUrl()]);
    }

    public function sheetsOAuthCallback(Request $request)
    {
        $code = $request->query('code');
        if (!$code) {
            return response('OAuth dibatalkan atau kode tidak ditemukan.', 400);
        }

        $res = $this->sheets->exchangeOAuthCode((string) $code);
        if (empty($res['ok'])) {
            return response('Gagal menukar token OAuth: ' . ($res['error'] ?? ''), 400);
        }

        return response('<html><body style="font-family:sans-serif;text-align:center;padding:40px;background:#FAF2E7;color:#1E261F;"><h2>Google Sheets Terhubung!</h2><p>Anda bisa menutup tab ini dan kembali ke Otonota.</p><script>setTimeout(()=>window.close(),1500);</script></body></html>', 200)
            ->header('Content-Type', 'text/html');
    }
}
