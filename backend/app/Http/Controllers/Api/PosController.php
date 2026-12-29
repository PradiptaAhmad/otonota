<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ItemPenjualan;
use App\Models\Pengguna;
use App\Models\Produk;
use App\Models\TransaksiPenjualan;
use App\Services\FefoHppService;
use App\Services\GoogleSheetsService;
use App\Services\MidtransService;
use App\Services\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PosController extends Controller
{
    public function __construct(
        private readonly FefoHppService $fefoHpp,
        private readonly WhatsAppService $wa,
        private readonly MidtransService $midtrans,
        private readonly GoogleSheetsService $sheets,
    ) {}

    public function index(): JsonResponse
    {
        $list = TransaksiPenjualan::with(['pengguna:id,nama', 'items.produk:id,nama,satuan', 'items.batchStok:id,kode_batch,tanggal_kadaluwarsa'])
            ->orderByDesc('waktu_transaksi')
            ->limit(30)
            ->get();

        return response()->json(['data' => $list]);
    }

    public function checkout(Request $request): JsonResponse
    {
        $data = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.produk_id' => 'required|integer|exists:produk,id',
            'items.*.jumlah' => 'required|integer|min:1',
            'diskon' => 'nullable|numeric|min:0',
            'uang_diterima' => 'nullable|numeric|min:0',
            'metode_bayar' => 'required|in:tunai,qris',
            'no_wa_pelanggan' => 'nullable|string|max:30',
        ]);

        $authUser = $request->attributes->get('auth_user') ?? Pengguna::first();

        try {
            $result = DB::transaction(function () use ($data, $authUser) {
                $subtotal = 0;
                $totalItem = 0;
                $preparedItems = [];

                foreach ($data['items'] as $row) {
                    $produk = Produk::findOrFail($row['produk_id']);
                    $qty = (int) $row['jumlah'];
                    $lineTotal = $produk->harga_jual * $qty;
                    $subtotal += $lineTotal;
                    $totalItem += $qty;
                    $preparedItems[] = ['produk' => $produk, 'qty' => $qty, 'line_total' => $lineTotal];
                }

                $diskon = (float) ($data['diskon'] ?? 0);
                $afterDiscount = max(0, $subtotal - $diskon);
                $isQris = $data['metode_bayar'] === 'qris';

                // Pajak / MDR QRIS Midtrans 0,7%
                $biayaAdmin = $isQris ? round($afterDiscount * 0.007) : 0;
                $totalBayar = $afterDiscount + $biayaAdmin;
                $uangDiterima = $isQris ? $totalBayar : (float) ($data['uang_diterima'] ?? $totalBayar);
                $kembalian = $isQris ? 0 : max(0, $uangDiterima - $totalBayar);

                $kodeTrx = 'TRX-' . now()->format('ymdHis') . '-' . strtoupper(Str::random(3));

                $trx = TransaksiPenjualan::create([
                    'pengguna_id' => $authUser->id,
                    'kode_transaksi' => $kodeTrx,
                    'total_item' => $totalItem,
                    'subtotal' => $subtotal,
                    'diskon' => $diskon,
                    'biaya_admin' => $biayaAdmin,
                    'total_bayar' => $totalBayar,
                    'uang_diterima' => $uangDiterima,
                    'kembalian' => $kembalian,
                    'metode_bayar' => $data['metode_bayar'],
                    'status_pembayaran' => $isQris ? 'pending' : 'paid',
                    'no_wa_pelanggan' => $data['no_wa_pelanggan'] ?? null,
                    'waktu_transaksi' => now(),
                ]);

                $fefoLogs = [];
                $midtransItems = [];
                $lowStockAlerts = [];
                foreach ($preparedItems as $entry) {
                    /** @var Produk $produk */
                    $produk = $entry['produk'];
                    $potongan = $this->fefoHpp->deductStockFefo(
                        $produk,
                        $entry['qty'],
                        'transaksi_penjualan',
                        $trx->id,
                        "POS {$trx->kode_transaksi}"
                    );

                    $sisaStok = (int) $produk->batches()->sum('jumlah_sisa');
                    if ($sisaStok <= $produk->stok_minimum) {
                        $lowStockAlerts[] = [
                            'produk' => $produk,
                            'sisa_stok' => $sisaStok,
                        ];
                    }

                    foreach ($potongan as $p) {
                        ItemPenjualan::create([
                            'transaksi_penjualan_id' => $trx->id,
                            'produk_id' => $produk->id,
                            'batch_stok_id' => $p['batch_stok_id'],
                            'jumlah' => $p['jumlah'],
                            'harga_satuan' => $produk->harga_jual,
                            'hpp_satuan' => $produk->hpp_rata_rata,
                            'subtotal' => $produk->harga_jual * $p['jumlah'],
                        ]);
                    }

                    $midtransItems[] = [
                        'id' => (string) $produk->id,
                        'price' => (int) round($produk->harga_jual),
                        'quantity' => $entry['qty'],
                        'name' => substr($produk->nama, 0, 50),
                    ];

                    $fefoLogs[] = [
                        'produk' => $produk->nama,
                        'potongan_batch' => $potongan,
                    ];
                }

                if ($isQris && $biayaAdmin > 0) {
                    $midtransItems[] = [
                        'id' => 'QRIS-FEE-07',
                        'price' => (int) round($biayaAdmin),
                        'quantity' => 1,
                        'name' => 'Biaya QRIS (0,7%)',
                    ];
                }
                if ($isQris && $diskon > 0) {
                    $midtransItems[] = [
                        'id' => 'DISKON',
                        'price' => -(int) round($diskon),
                        'quantity' => 1,
                        'name' => 'Diskon',
                    ];
                }

                return [
                    'trx' => $trx,
                    'fefo_logs' => $fefoLogs,
                    'midtrans_items' => $midtransItems,
                    'low_stock_alerts' => $lowStockAlerts,
                ];
            });

            /** @var TransaksiPenjualan $trx */
            $trx = $result['trx'];
            $midtransRes = null;

            if ($trx->metode_bayar === 'qris') {
                $midtransRes = $this->midtrans->chargeQris(
                    $trx->kode_transaksi,
                    (int) round($trx->total_bayar),
                    $result['midtrans_items']
                );
                if (!empty($midtransRes['ok'])) {
                    $trx->update([
                        'midtrans_transaction_id' => $midtransRes['transaction_id'],
                        'qris_url' => $midtransRes['qr_url'],
                        'qris_string' => $midtransRes['qr_string'],
                        'status_pembayaran' => $midtransRes['transaction_status'] ?? 'pending',
                    ]);
                }
            }

            $waStatus = null;
            if (!empty($data['no_wa_pelanggan'])) {
                $trx->load('items.produk');
                $lines = $trx->items->map(fn ($i) => "- {$i->produk->nama} x{$i->jumlah} = Rp " . number_format($i->subtotal, 0, ',', '.'))->implode("\n");
                $feeLine = $trx->biaya_admin > 0 ? "\nBiaya QRIS (0,7%): Rp " . number_format($trx->biaya_admin, 0, ',', '.') : '';
                $msg = "*Struk Digital Otonota*\nNo: {$trx->kode_transaksi}\n{$lines}{$feeLine}\n\nTotal: *Rp " . number_format($trx->total_bayar, 0, ',', '.') . "*\nMetode: " . strtoupper($trx->metode_bayar) . "\nTerima kasih telah berbelanja!";
                $waStatus = $this->wa->sendText($data['no_wa_pelanggan'], $msg);
            }

            // Kirim peringatan WA otomatis ke pemasok utama jika stok produk menipis
            $supplierAlerts = [];
            foreach ($result['low_stock_alerts'] as $alert) {
                /** @var Produk $prod */
                $prod = $alert['produk'];
                $primaryQuote = $prod->produkPemasok()->with('pemasok')->orderBy('prioritas', 'asc')->first();
                if ($primaryQuote?->pemasok?->no_wa) {
                    $pesanSup = "*PERINGATAN STOK MENIPIS — OTONOTA*\n"
                        . "Produk: *{$prod->nama}* (ID #{$prod->id})\n"
                        . "Sisa Stok: *{$alert['sisa_stok']} {$prod->satuan}* (batas min: {$prod->stok_minimum})\n"
                        . "Mohon kesiapan stok untuk rencana restock berikutnya. Terima kasih.";
                    $waSup = $this->wa->sendText($primaryQuote->pemasok->no_wa, $pesanSup);
                    $supplierAlerts[] = [
                        'produk' => $prod->nama,
                        'pemasok' => $primaryQuote->pemasok->nama,
                        'no_wa' => $primaryQuote->pemasok->no_wa,
                        'wa_ok' => $waSup['ok'] ?? false,
                    ];
                }
            }

            $sheetsRes = $this->sheets->appendSale($trx);

            return response()->json([
                'message' => $trx->metode_bayar === 'qris'
                    ? 'QRIS Midtrans berhasil dibuat. Silakan scan QR untuk membayar.'
                    : 'Transaksi tunai berhasil & stok batch FEFO terpotong.',
                'data' => $trx->fresh(['items.produk', 'items.batchStok']),
                'fefo_logs' => $result['fefo_logs'],
                'midtrans' => $midtransRes,
                'wa_receipt' => $waStatus,
                'supplier_alerts' => $supplierAlerts,
                'google_sheets' => $sheetsRes,
            ], 201);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function qrisStatus(string $kodeTransaksi): JsonResponse
    {
        $trx = TransaksiPenjualan::where('kode_transaksi', $kodeTransaksi)->firstOrFail();
        $res = $this->midtrans->checkStatus($kodeTransaksi);

        if (!empty($res['ok'])) {
            $status = $res['transaction_status'];
            $mapped = in_array($status, ['settlement', 'capture']) ? 'paid' : $status;
            $trx->update(['status_pembayaran' => $mapped]);
        }

        return response()->json([
            'kode_transaksi' => $trx->kode_transaksi,
            'status_pembayaran' => $trx->status_pembayaran,
            'midtrans' => $res,
        ]);
    }
}
