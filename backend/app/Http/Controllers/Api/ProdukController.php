<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BatchStok;
use App\Models\ItemPo;
use App\Models\Pemasok;
use App\Models\Pengguna;
use App\Models\PesananPembelian;
use App\Models\Produk;
use App\Services\AiAgentService;
use App\Services\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ProdukController extends Controller
{
    public function __construct(
        private readonly AiAgentService $agent,
        private readonly WhatsAppService $wa,
    ) {}
    public function index(Request $request): JsonResponse
    {
        $query = Produk::with([
            'batches' => function ($q) {
                $q->select(['id', 'produk_id', 'kode_batch', 'jumlah_awal', 'jumlah_sisa', 'harga_beli_satuan', 'tanggal_kadaluwarsa', 'tanggal_masuk'])
                    ->where('jumlah_sisa', '>', 0)
                    ->orderByRaw('tanggal_kadaluwarsa ASC NULLS LAST');
            },
            'produkPemasok:id,produk_id,pemasok_id,harga_beli,moq,ongkos_kirim,prioritas',
            'produkPemasok.pemasok:id,kode_pemasok,nama,no_wa,ongkos_kirim_default,lead_time_hari',
        ])->where('aktif', true);

        if ($request->filled('kategori') && $request->kategori !== 'semua') {
            $query->where('kategori', $request->kategori);
        }

        if ($request->filled('q')) {
            $search = strtolower($request->q);
            $query->where(function ($sub) use ($search) {
                $sub->whereRaw('LOWER(nama) LIKE ?', ["%{$search}%"])
                    ->orWhere('kode_barcode', 'like', "%{$search}%");
            });
        }

        $items = $query->orderBy('nama')->get()->map(function ($p) {
            $totalStok = (int) $p->batches->sum('jumlah_sisa');
            $nearestEd = $p->batches->first()?->tanggal_kadaluwarsa?->toDateString();

            return [
                'id' => $p->id,
                'kode_barcode' => $p->kode_barcode,
                'nama' => $p->nama,
                'kategori' => $p->kategori,
                'satuan' => $p->satuan,
                'gambar_url' => $p->gambar_url,
                'harga_jual' => $p->harga_jual,
                'hpp_rata_rata' => $p->hpp_rata_rata,
                'margin_persen' => $p->margin_persen,
                'margin_minimum_persen' => $p->margin_minimum_persen,
                'stok_minimum' => $p->stok_minimum,
                'kecepatan_jual_harian' => $p->kecepatan_jual_harian,
                'total_stok' => $totalStok,
                'nearest_ed' => $nearestEd,
                'stok_menipis' => $totalStok <= $p->stok_minimum,
                'batches' => $p->batches,
                'pemasok' => $p->produkPemasok,
            ];
        });

        return response()->json(['data' => $items]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kode_barcode' => 'required|string|max:64|unique:produk,kode_barcode',
            'nama' => 'required|string|max:255',
            'kategori' => 'required|in:frozen,bahan_dapur,sembako,minuman,lainnya',
            'satuan' => 'required|string|max:32',
            'harga_jual' => 'required|numeric|min:0',
            'hpp_rata_rata' => 'required|numeric|min:0',
            'margin_minimum_persen' => 'nullable|numeric|min:0|max:95',
            'stok_minimum' => 'nullable|integer|min:0',
            'stok_awal' => 'nullable|integer|min:0',
            'tanggal_kadaluwarsa' => 'nullable|date',
            'gambar' => 'nullable|image|max:5120',
        ]);

        $defaultImages = [
            'frozen' => '/images/products/nugget.svg',
            'bahan_dapur' => '/images/products/minyak.svg',
            'sembako' => '/images/products/beras.svg',
            'minuman' => '/images/products/susu.svg',
            'lainnya' => '/images/products/tepung.svg',
        ];

        $gambarUrl = $defaultImages[$data['kategori']] ?? '/images/products/tepung.svg';
        if ($request->hasFile('gambar')) {
            $path = $request->file('gambar')->store('products', 'public');
            $gambarUrl = '/storage/' . $path;
        }

        $produk = Produk::create([
            'kode_barcode' => $data['kode_barcode'],
            'nama' => $data['nama'],
            'kategori' => $data['kategori'],
            'satuan' => $data['satuan'],
            'gambar_url' => $gambarUrl,
            'harga_jual' => $data['harga_jual'],
            'hpp_rata_rata' => $data['hpp_rata_rata'],
            'margin_minimum_persen' => $data['margin_minimum_persen'] ?? 15,
            'stok_minimum' => $data['stok_minimum'] ?? 10,
            'kecepatan_jual_harian' => 1.0,
            'perlu_batch_ed' => true,
            'aktif' => true,
        ]);

        // Berlaku untuk semua produk dengan nama yang sama
        Produk::whereRaw('LOWER(nama) = ?', [strtolower($produk->nama)])
            ->update(['gambar_url' => $gambarUrl]);

        if (($data['stok_awal'] ?? 0) > 0) {
            BatchStok::create([
                'produk_id' => $produk->id,
                'kode_batch' => 'INIT-' . now()->format('ymd') . '-' . $produk->id,
                'jumlah_awal' => $data['stok_awal'],
                'jumlah_sisa' => $data['stok_awal'],
                'harga_beli_satuan' => $data['hpp_rata_rata'],
                'tanggal_kadaluwarsa' => $data['tanggal_kadaluwarsa'] ?? now()->addDays(90)->toDateString(),
            ]);
        }

        return response()->json(['data' => $produk, 'message' => 'Produk berhasil ditambahkan.'], 201);
    }

    /**
     * Role Gudang & Pemilik: kelola QR/barcode batang & gambar produk (berlaku untuk semua produk yang sama).
     */
    public function manage(Request $request, Produk $produk): JsonResponse
    {
        $data = $request->validate([
            'kode_barcode' => 'required|string|max:64|unique:produk,kode_barcode,' . $produk->id,
            'nama' => 'nullable|string|max:255',
            'gambar' => 'nullable|image|max:5120',
            'gambar_url' => 'nullable|string|max:500',
        ]);

        $gambarUrl = $produk->gambar_url;
        if ($request->hasFile('gambar')) {
            $path = $request->file('gambar')->store('products', 'public');
            $gambarUrl = '/storage/' . $path;
        } elseif (!empty($data['gambar_url'])) {
            $gambarUrl = $data['gambar_url'];
        }

        $produk->update([
            'kode_barcode' => $data['kode_barcode'],
            'nama' => $data['nama'] ?? $produk->nama,
            'gambar_url' => $gambarUrl,
        ]);

        // Berlaku untuk semua produk dengan nama yang sama
        if ($gambarUrl) {
            Produk::whereRaw('LOWER(nama) = ?', [strtolower($produk->nama)])
                ->update(['gambar_url' => $gambarUrl]);
        }

        return response()->json([
            'message' => "Produk #{$produk->id} ({$produk->nama}) diperbarui & berlaku untuk semua produk yang sama.",
            'data' => $produk->fresh(),
        ]);
    }

    public function suppliers(): JsonResponse
    {
        return response()->json(['data' => Pemasok::where('aktif', true)->orderBy('nama')->get()]);
    }

    public function updateSupplier(Request $request, Pemasok $pemasok): JsonResponse
    {
        $data = $request->validate([
            'no_wa' => 'required|string|max:30',
            'nama' => 'nullable|string|max:255',
        ]);

        $pemasok->update([
            'no_wa' => $data['no_wa'],
            'nama' => $data['nama'] ?? $pemasok->nama,
        ]);

        return response()->json([
            'message' => "Nomor WA pemasok {$pemasok->nama} diperbarui menjadi {$pemasok->no_wa}.",
            'data' => $pemasok,
        ]);
    }

    public function aiWeeklyAnalysis(): JsonResponse
    {
        return response()->json($this->agent->analyzeWeeklyAndRecommend());
    }

    public function requestRestock(Request $request, Produk $produk): JsonResponse
    {
        $data = $request->validate([
            'jumlah' => 'required|integer|min:1',
        ]);

        $authUser = $request->attributes->get('auth_user') ?? Pengguna::first();
        $quote = $produk->produkPemasok()->with('pemasok')->orderBy('prioritas', 'asc')->first();
        if (!$quote || !$quote->pemasok) {
            return response()->json(['message' => 'Produk ini belum memiliki data pemasok.'], 422);
        }

        $qty = max((int) $data['jumlah'], (int) $quote->moq);
        $totalBarang = $qty * (float) $quote->harga_beli;
        $ongkir = (float) ($quote->ongkos_kirim ?: $quote->pemasok->ongkos_kirim_default);

        $po = PesananPembelian::create([
            'pemasok_id' => $quote->pemasok_id,
            'pengguna_id' => $authUser->id,
            'kode_po' => 'PO-' . now()->format('ymd') . '-' . strtoupper(Str::random(4)),
            'total_barang' => $totalBarang,
            'ongkos_kirim' => $ongkir,
            'total_biaya' => $totalBarang + $ongkir,
            'status' => 'SENT_TO_SUPPLIER',
            'disetujui_pada' => now(),
            'catatan' => 'Request restock manual oleh pegawai dari Kelola Produk',
        ]);

        ItemPo::create([
            'pesanan_pembelian_id' => $po->id,
            'produk_pemasok_id' => $quote->id,
            'produk_id' => $produk->id,
            'jumlah_dipesan' => $qty,
            'jumlah_diterima' => 0,
            'harga_satuan_po' => $quote->harga_beli,
            'subtotal' => $totalBarang,
        ]);

        $pesanWa = "*REQUEST RESTOCK OTONOTA*\n"
            . "No PO: *{$po->kode_po}*\n"
            . "Produk: *{$produk->nama}*\n"
            . "Jumlah Pesan: *{$qty} {$produk->satuan}*\n"
            . "Estimasi Total: Rp " . number_format($po->total_biaya, 0, ',', '.') . "\n"
            . "Mohon diproses untuk pengiriman. Terima kasih.";

        $waRes = $this->wa->sendText($quote->pemasok->no_wa, $pesanWa);
        if (!empty($waRes['ok'])) {
            $po->update(['dikirim_wa_pada' => now()]);
        }

        return response()->json([
            'message' => "Request restock {$produk->nama} ({$qty} {$produk->satuan}) dibuat ({$po->kode_po}) & dikirim ke {$quote->pemasok->nama}.",
            'data' => $po->load('pemasok', 'items.produk'),
            'wa_result' => $waRes,
        ], 201);
    }
}
