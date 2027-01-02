<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PenerimaanBarang;
use App\Models\Pengguna;
use App\Models\PesananPembelian;
use App\Models\ProdukPemasok;
use App\Services\AiAgentService;
use App\Services\ReceiptStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PenerimaanController extends Controller
{
    public function __construct(
        private readonly AiAgentService $agent,
        private readonly ReceiptStorageService $receiptStorage,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = PenerimaanBarang::with(['pesananPembelian.pemasok', 'pengguna:id,nama', 'items.produk'])
            ->orderByDesc('waktu_terima');

        $hasDateFilter = $request->filled('tanggal') || $request->filled('bulan') || $request->filled('tahun');

        if ($request->filled('tanggal')) {
            $query->whereDate('waktu_terima', $request->string('tanggal')->toString());
        } else {
            if ($request->filled('tahun')) {
                $query->whereYear('waktu_terima', $request->integer('tahun'));
            }
            if ($request->filled('bulan')) {
                $query->whereMonth('waktu_terima', $request->integer('bulan'));
            }
        }

        // Default: tampilkan 1 minggu terakhir saja agar ringan jika tidak ada filter tanggal/bulan/tahun
        if (! $hasDateFilter) {
            $query->where('waktu_terima', '>=', now()->subDays(7));
        }

        if ($request->filled('q')) {
            $search = '%' . mb_strtolower(trim($request->string('q')->toString())) . '%';
            $query->where(function ($sub) use ($search) {
                $sub->whereRaw('LOWER(kode_penerimaan) LIKE ?', [$search])
                    ->orWhereHas('pesananPembelian', function ($poQ) use ($search) {
                        $poQ->whereRaw('LOWER(kode_po) LIKE ?', [$search])
                            ->orWhereHas('pemasok', fn ($supQ) => $supQ->whereRaw('LOWER(nama) LIKE ?', [$search]));
                    });
            });
        }

        $list = $query->limit(50)->get()->map(function (PenerimaanBarang $p) {
            $arr = $p->toArray();
            $arr['foto_nota_url'] = $this->receiptStorage->getTemporaryUrl($p->foto_nota_path);

            return $arr;
        });

        $incomingPo = PesananPembelian::with(['pemasok', 'items.produk'])
            ->whereIn('status', ['SENT_TO_SUPPLIER', 'APPROVED', 'PARTIAL_RECEIVED', 'BACKORDER'])
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'penerimaan' => $list,
            'incoming_po' => $incomingPo,
            'filter_applied' => [
                'default_7_days' => ! $hasDateFilter,
                'tanggal' => $request->input('tanggal'),
                'bulan' => $request->input('bulan'),
                'tahun' => $request->input('tahun'),
                'q' => $request->input('q'),
            ],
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
        $storageMeta = null;
        if ($request->hasFile('foto_nota')) {
            $storageMeta = $this->receiptStorage->storeCompressedReceipt($request->file('foto_nota'), 'nota');
            $fotoPath = $storageMeta['path'];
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
            'storage' => $storageMeta,
        ], 201);
    }

    /**
     * Upload foto nota langsung ke Cloudflare R2 (kompresi format sama <= 500 KB).
     */
    public function uploadReceipt(Request $request): JsonResponse
    {
        $request->validate([
            'foto_nota' => 'required|image|mimes:jpeg,jpg,png,webp|max:5120',
        ]);

        $meta = $this->receiptStorage->storeCompressedReceipt($request->file('foto_nota'), 'nota');

        return response()->json([
            'message' => 'Foto nota berhasil dikompres dan disimpan ke Cloudflare R2.',
            'data' => [
                ...$meta,
                'url' => $this->receiptStorage->getTemporaryUrl($meta['path']),
            ],
        ], 201);
    }

    public function receiptPresignedUrl(Request $request): JsonResponse
    {
        $data = $request->validate([
            'path' => 'required|string|max:255',
        ]);

        return response()->json([
            'url' => $this->receiptStorage->getTemporaryUrl($data['path']),
        ]);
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
