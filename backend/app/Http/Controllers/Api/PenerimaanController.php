<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PenerimaanBarang;
use App\Models\Pengguna;
use App\Models\PesananPembelian;
use App\Models\ProdukPemasok;
use App\Services\AiAgentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PenerimaanController extends Controller
{
    public function __construct(private readonly AiAgentService $agent) {}

    public function index(): JsonResponse
    {
        $list = PenerimaanBarang::with(['pesananPembelian.pemasok', 'pengguna:id,nama', 'items.produk'])
            ->orderByDesc('waktu_terima')
            ->limit(25)
            ->get();

        $incomingPo = PesananPembelian::with(['pemasok', 'items.produk'])
            ->whereIn('status', ['SENT_TO_SUPPLIER', 'APPROVED', 'PARTIAL_RECEIVED', 'BACKORDER'])
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'penerimaan' => $list,
            'incoming_po' => $incomingPo,
        ]);
    }

    /**
     * Gudang upload foto nota + verifikasi fisik -> Agen AI rekonsiliasi dengan PO aktif.
     */
    public function reconcile(Request $request, PesananPembelian $po): JsonResponse
    {
        $data = $request->validate([
            'foto_nota' => 'nullable|image|max:5120',
            'items' => 'nullable|array',
            'items.*.item_po_id' => 'required|integer|exists:item_po,id',
            'items.*.jumlah_fisik_nota' => 'required|integer|min:0',
            'items.*.harga_nota' => 'required|numeric|min:0',
            'items.*.tanggal_kadaluwarsa' => 'nullable|date',
        ]);

        $authUser = $request->attributes->get('auth_user') ?? Pengguna::first();

        $fotoPath = null;
        if ($request->hasFile('foto_nota')) {
            $fotoPath = $request->file('foto_nota')->store('nota', 'public');
        }

        $penerimaan = $this->agent->extractAndReconcileReceipt(
            $po,
            $authUser->id,
            $fotoPath,
            $data['items'] ?? []
        );

        return response()->json([
            'message' => $penerimaan->status_rekonsiliasi === 'DISCREPANCY'
                ? 'Nota diekstrak: Ditemukan selisih dengan PO! Menunggu pilihan pemilik (1 dari 3 opsi).'
                : 'Nota cocok 100% dengan PO! Stok batch & HPP Moving Average diperbarui.',
            'data' => $penerimaan,
        ], 201);
    }

    /**
     * Penanganan Barang Kurang (3 Opsi 1-Klik oleh Pemilik):
     * PARTIAL_CLOSE | BACKORDER | FIND_BACKUP_SUPPLIER
     */
    public function resolveDiscrepancy(Request $request, PenerimaanBarang $penerimaan): JsonResponse
    {
        $data = $request->validate([
            'opsi' => 'required|in:PARTIAL_CLOSE,BACKORDER,FIND_BACKUP_SUPPLIER',
        ]);

        $penerimaan->load('pesananPembelian', 'items.produk');
        $penerimaan->opsi_barang_kurang = $data['opsi'];
        $penerimaan->status_rekonsiliasi = 'RESOLVED';
        $penerimaan->save();

        $po = $penerimaan->pesananPembelian;
        $backupQuotes = [];

        if ($data['opsi'] === 'PARTIAL_CLOSE') {
            $po->status = 'COMPLETED';
            $po->catatan = trim(($po->catatan ?? '') . ' | Ditutup parsial oleh pemilik.');
        } elseif ($data['opsi'] === 'BACKORDER') {
            $po->status = 'BACKORDER';
            $po->catatan = trim(($po->catatan ?? '') . ' | Menunggu kiriman susulan (backorder).');
        } elseif ($data['opsi'] === 'FIND_BACKUP_SUPPLIER') {
            $po->status = 'COMPLETED';
            $shortProdukIds = $penerimaan->items
                ->filter(fn ($i) => $i->selisih_qty < 0)
                ->pluck('produk_id')
                ->all();

            if (!empty($shortProdukIds)) {
                $backupQuotes = ProdukPemasok::with(['pemasok', 'produk'])
                    ->whereIn('produk_id', $shortProdukIds)
                    ->where('pemasok_id', '!=', $po->pemasok_id)
                    ->orderBy('harga_beli', 'asc')
                    ->get();
            }
        }
        $po->save();

        return response()->json([
            'message' => 'Keputusan pemilik (' . $data['opsi'] . ') berhasil diterapkan.',
            'data' => $penerimaan->fresh(['pesananPembelian.pemasok', 'items.produk']),
            'backup_quotes' => $backupQuotes,
        ]);
    }
}
