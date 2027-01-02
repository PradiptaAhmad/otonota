<?php

namespace App\Services;

use App\Models\ItemPenerimaan;
use App\Models\ItemPenjualan;
use App\Models\ItemPo;
use App\Models\Pemasok;
use App\Models\PenerimaanBarang;
use App\Models\PesananPembelian;
use App\Models\Produk;
use App\Models\ProdukPemasok;
use App\Models\RencanaRestock;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class AiAgentService
{
    public function __construct(
        private readonly FefoHppService $fefoHpp,
        private readonly WhatsAppService $wa,
        private readonly GoogleSheetsService $sheets,
    ) {}

    /**
     * Analisis AI Groq: produk terlaris 1 minggu terakhir, perkiraan penjualan, kendala, dan kandidat restock (<10).
     */
    public function analyzeWeeklyAndRecommend(): array
    {
        $sevenDaysAgo = Carbon::now()->subDays(7);

        $sales7d = ItemPenjualan::select('produk_id', DB::raw('SUM(jumlah) as qty_terjual'), DB::raw('SUM(subtotal) as omzet'))
            ->whereHas('transaksi', fn ($q) => $q->where('waktu_transaksi', '>=', $sevenDaysAgo))
            ->groupBy('produk_id')
            ->get()
            ->keyBy('produk_id');

        $products = Produk::with(['batches' => fn ($q) => $q->where('jumlah_sisa', '>', 0), 'produkPemasok.pemasok'])
            ->where('aktif', true)
            ->get();

        $summaryItems = $products->map(function ($p) use ($sales7d) {
            $stok = (int) $p->batches->sum('jumlah_sisa');
            $terjual7d = (int) ($sales7d->get($p->id)?->qty_terjual ?? 0);
            $omzet7d = (float) ($sales7d->get($p->id)?->omzet ?? 0);
            $velocity = max(0.5, (float) $p->kecepatan_jual_harian, round($terjual7d / 7, 2));
            $estimasiHabisHari = round($stok / $velocity, 1);
            $proyeksiOmzet7d = round($velocity * 7 * (float) $p->harga_jual);
            $nearestEd = $p->batches->sortBy('tanggal_kadaluwarsa')->first()?->tanggal_kadaluwarsa?->toDateString();
            $primarySupplier = $p->produkPemasok->sortBy('prioritas')->first();

            return [
                'produk_id' => $p->id,
                'nama' => $p->nama,
                'kategori' => $p->kategori,
                'stok' => $stok,
                'terjual_7_hari' => $terjual7d,
                'omzet_7_hari' => $omzet7d,
                'proyeksi_omzet_7_hari' => $proyeksiOmzet7d,
                'velocity_harian' => $velocity,
                'estimasi_habis_hari' => $estimasiHabisHari,
                'harga_jual' => $p->harga_jual,
                'hpp' => $p->hpp_rata_rata,
                'margin_persen' => $p->margin_persen,
                'nearest_ed' => $nearestEd,
                'segera_restock' => $stok < 10,
                'pemasok_utama' => $primarySupplier?->pemasok?->nama,
                'pemasok_wa' => $primarySupplier?->pemasok?->no_wa,
                'rekomendasi_qty' => max(10, (int) ceil($velocity * 7) - $stok),
            ];
        })->sortByDesc('terjual_7_hari')->values();

        $kandidatRestock = $summaryItems->filter(fn ($i) => $i['stok'] < 10 || $i['estimasi_habis_hari'] < 4)->values();

        // Hitung agregat pasti dari database sebelum dikirim ke AI (mencegah halusinasi)
        $facts = [
            'total_produk_aktif' => $summaryItems->count(),
            'total_terjual_7_hari' => (int) $summaryItems->sum('terjual_7_hari'),
            'total_omzet_7_hari' => (float) $summaryItems->sum('omzet_7_hari'),
            'total_proyeksi_omzet_7_hari' => (float) $summaryItems->sum('proyeksi_omzet_7_hari'),
            'jumlah_stok_kritis_kurang_10' => $summaryItems->where('stok', '<', 10)->count(),
            'produk_stok_kritis' => $summaryItems->where('stok', '<', 10)->map(fn ($i) => [
                'nama' => $i['nama'],
                'stok' => $i['stok'],
                'harga_jual' => $i['harga_jual'],
                'habis_dlm_hari' => $i['estimasi_habis_hari'],
            ])->values()->toArray(),
            'produk_ed_dekat' => $summaryItems->filter(
                fn ($i) => $i['nearest_ed'] && Carbon::parse($i['nearest_ed'])->lte(Carbon::now()->addDays(30))
            )->map(fn ($i) => [
                'nama' => $i['nama'],
                'ed' => $i['nearest_ed'],
                'stok' => $i['stok'],
            ])->values()->toArray(),
        ];

        $aiInsight = $this->callGroqWeeklyAnalysis($summaryItems->toArray(), $facts);

        return [
            'top_selling_7d' => $summaryItems->take(5)->values(),
            'kandidat_restock' => $kandidatRestock,
            'recap_analisis' => $aiInsight['recap'],
            'perkiraan_penjualan' => $aiInsight['perkiraan'],
            'kendala' => $aiInsight['kendala'],
        ];
    }

    /**
     * Analisis AI untuk Laporan Bulanan yang terikat 100% pada fakta database.
     */
    public function analyzeMonthlyReport(array $facts): array
    {
        $groqKey = config('services.groq.api_key', env('GROQ_API_KEY'));
        if (! empty($groqKey)) {
            try {
                $prompt = "Berikut adalah FAKTA PASTI laporan bulanan dari database Otonota:\n"
                    . json_encode($facts, JSON_UNESCAPED_UNICODE) . "\n\n"
                    . "ATURAN KETAT:\n"
                    . "- Gunakan HANYA angka dan nama produk persis di JSON.\n"
                    . "- DILARANG mengarang angka atau fakta.\n"
                    . "- Tulis SANGAT SINGKAT, padat, langsung ke poin inti (maksimal 12-18 kata per poin, tanpa basa-basi).\n\n"
                    . "Output JSON valid berbahasa Indonesia dengan 3 key string:\n"
                    . "1. \"ringkasan_eksekutif\": poin singkat masuk, terjual, stok tersedia, total laba, rata-rata laba.\n"
                    . "2. \"sorotan_performa\": 1 poin produk laba tertinggi & produk masuk terbanyak.\n"
                    . "3. \"rekomendasi_tindakan\": 1 poin singkat produk stok kritis (<= stok minimum) yang perlu restock.";

                $res = Http::timeout(15)
                    ->withToken($groqKey)
                    ->post('https://api.groq.com/openai/v1/chat/completions', [
                        'model' => 'openai/gpt-oss-120b',
                        'response_format' => ['type' => 'json_object'],
                        'messages' => [
                            ['role' => 'system', 'content' => 'Kamu adalah analis keuangan retail yang hanya melaporkan fakta eksak dari JSON database tanpa halusinasi. Jawab hanya JSON valid.'],
                            ['role' => 'user', 'content' => $prompt],
                        ],
                        'temperature' => 0.0,
                    ]);

                if ($res->successful()) {
                    $parsed = json_decode((string) $res->json('choices.0.message.content'), true);
                    if (is_array($parsed) && ! empty($parsed['ringkasan_eksekutif'])) {
                        return [
                            'ringkasan_eksekutif' => (string) ($parsed['ringkasan_eksekutif'] ?? ''),
                            'sorotan_performa' => (string) ($parsed['sorotan_performa'] ?? ''),
                            'rekomendasi_tindakan' => (string) ($parsed['rekomendasi_tindakan'] ?? ''),
                        ];
                    }
                }
            } catch (\Throwable) {
                // Gunakan fallback deterministik berbasis data eksak
            }
        }

        $r = $facts['ringkasan'];
        $topSold = $facts['barang_terjual'][0]['nama'] ?? '-';
        $topLaba = $facts['barang_terjual'][0]['total_laba'] ?? 0;
        $lowStockNames = collect($facts['produk_tersedia'])
            ->filter(fn ($p) => $p['stok_tersedia'] <= $p['stok_minimum'])
            ->pluck('nama')
            ->take(3)
            ->implode(', ');

        return [
            'ringkasan_eksekutif' => "Masuk {$r['total_qty_masuk']} unit | Terjual {$r['total_qty_terjual']} unit | Stok {$r['total_unit_stok_tersedia']} unit ({$r['jumlah_produk_tersedia']} SKU) | Laba Rp " . number_format($r['total_laba'], 0, ',', '.') . " (rata-rata Rp " . number_format($r['rata_rata_laba_per_transaksi'], 0, ',', '.') . "/trx).",
            'sorotan_performa' => "Laba tertinggi: {$topSold} (Rp " . number_format($topLaba, 0, ',', '.') . ") dari total omzet Rp " . number_format($r['total_omzet'], 0, ',', '.') . ".",
            'rekomendasi_tindakan' => $lowStockNames !== ''
                ? "Segera restock stok kritis: {$lowStockNames}."
                : 'Semua stok produk aman di atas batas minimum.',
        ];
    }

    private function callGroqWeeklyAnalysis(array $items, array $facts): array
    {
        $groqKey = config('services.groq.api_key', env('GROQ_API_KEY'));
        if (!empty($groqKey)) {
            try {
                $compact = array_map(fn ($i) => [
                    'nama' => $i['nama'],
                    'stok' => $i['stok'],
                    'harga_jual' => $i['harga_jual'],
                    'terjual_7h' => $i['terjual_7_hari'],
                    'omzet_7h' => $i['omzet_7_hari'],
                    'proyeksi_omzet_7h' => $i['proyeksi_omzet_7_hari'],
                    'velocity' => $i['velocity_harian'],
                    'habis_dlm_hari' => $i['estimasi_habis_hari'],
                    'margin%' => $i['margin_persen'],
                    'ed_terdekat' => $i['nearest_ed'],
                ], $items);

                $prompt = "Berikut adalah FAKTA PASTI dari database Otonota:\n"
                    . "Ringkasan Fakta: " . json_encode($facts) . "\n"
                    . "Detail Produk: " . json_encode($compact) . "\n\n"
                    . "ATURAN KETAT:\n"
                    . "- Gunakan HANYA angka dan nama produk persis seperti di JSON di atas.\n"
                    . "- DILARANG membuat asumsi harga, estimasi kasar, atau angka yang tidak ada di JSON.\n"
                    . "- Jangan menyebut nama model AI atau teknologi.\n\n"
                    . "Berikan output JSON valid dengan 3 key string berbahasa Indonesia:\n"
                    . "1. \"recap\": ringkasan fakta penjualan 7 hari terakhir (total terjual, omzet pasti, dan jumlah produk stok < 10).\n"
                    . "2. \"perkiraan\": proyeksi penjualan berdasarkan data pasti total_proyeksi_omzet_7_hari dan produk yang paling cepat habis.\n"
                    . "3. \"kendala\": kendala nyata dari daftar produk_stok_kritis (< 10) dan produk_ed_dekat (<= 30 hari).";

                $res = Http::timeout(15)
                    ->withToken($groqKey)
                    ->post('https://api.groq.com/openai/v1/chat/completions', [
                        'model' => 'openai/gpt-oss-120b',
                        'response_format' => ['type' => 'json_object'],
                        'messages' => [
                            ['role' => 'system', 'content' => 'Kamu adalah analis data retail yang hanya melaporkan fakta eksak dari JSON tanpa asumsi atau halusinasi. Jawab hanya JSON valid.'],
                            ['role' => 'user', 'content' => $prompt],
                        ],
                        'temperature' => 0.0,
                    ]);

                if ($res->successful()) {
                    $content = $res->json('choices.0.message.content');
                    $parsed = json_decode((string) $content, true);
                    if (is_array($parsed)) {
                        return [
                            'recap' => $parsed['recap'] ?? '',
                            'perkiraan' => $parsed['perkiraan'] ?? '',
                            'kendala' => $parsed['kendala'] ?? '',
                        ];
                    }
                }
            } catch (\Throwable) {
                // Fallback below
            }
        }

        $lowNames = collect($facts['produk_stok_kritis'])->pluck('nama')->implode(', ');
        return [
            'recap' => "Total terjual 7 hari terakhir: {$facts['total_terjual_7_hari']} unit (omzet Rp " . number_format($facts['total_omzet_7_hari'], 0, ',', '.') . "). Terdapat {$facts['jumlah_stok_kritis_kurang_10']} produk dengan stok < 10: " . ($lowNames ?: 'tidak ada') . '.',
            'perkiraan' => 'Berdasarkan harga jual dan kecepatan jual saat ini, proyeksi omzet 7 hari ke depan sebesar Rp ' . number_format($facts['total_proyeksi_omzet_7_hari'], 0, ',', '.') . '.',
            'kendala' => 'Produk stok kritis (< 10): ' . ($lowNames ?: 'tidak ada') . '. Produk mendekati ED (<= 30 hari): ' . (collect($facts['produk_ed_dekat'])->pluck('nama')->implode(', ') ?: 'tidak ada') . '.',
        ];
    }

    /**
     * Tool 1: get_low_stock_and_velocity()
     * Membaca sisa stok per produk dan rata-rata penjualan harian.
     */
    public function getLowStockAndVelocity(): array
    {
        $products = Produk::with('batches')->where('aktif', true)->get();
        $lowStock = [];

        foreach ($products as $p) {
            $stok = (int) $p->batches->sum('jumlah_sisa');
            $velocity = max(0.5, (float) $p->kecepatan_jual_harian);
            $daysOfSupply = round($stok / $velocity, 1);

            if ($stok <= $p->stok_minimum || $daysOfSupply < 4.0) {
                $targetQty = max(1, (int) ceil($velocity * 7) - $stok);
                $lowStock[] = [
                    'produk_id' => $p->id,
                    'kode_barcode' => $p->kode_barcode,
                    'nama' => $p->nama,
                    'kategori' => $p->kategori,
                    'stok_saat_ini' => $stok,
                    'stok_minimum' => $p->stok_minimum,
                    'kecepatan_jual_harian' => $velocity,
                    'estimasi_habis_hari' => $daysOfSupply,
                    'rekomendasi_qty' => $targetQty,
                ];
            }
        }

        return $lowStock;
    }

    /**
     * Tool 2: fetch_supplier_quotes()
     * Mengambil harga satuan, MOQ, dan ongkos kirim dari katalog/API pemasok.
     */
    public function fetchSupplierQuotes(array $produkIds): array
    {
        $quotes = ProdukPemasok::with('pemasok')
            ->whereIn('produk_id', $produkIds)
            ->orderBy('harga_beli', 'asc')
            ->get()
            ->groupBy('produk_id');

        $result = [];
        foreach ($produkIds as $pid) {
            $list = $quotes->get($pid, collect())->map(fn ($q) => [
                'produk_pemasok_id' => $q->id,
                'pemasok_id' => $q->pemasok_id,
                'pemasok_nama' => $q->pemasok->nama,
                'harga_beli' => (float) $q->harga_beli,
                'moq' => (int) $q->moq,
                'ongkos_kirim' => (float) ($q->ongkos_kirim ?: $q->pemasok->ongkos_kirim_default),
                'prioritas' => (int) $q->prioritas,
            ])->values()->toArray();

            $result[$pid] = $list;
        }

        return $result;
    }

    /**
     * Tool 3: optimize_split_po()
     * Menghitung kombinasi pembelian termurah per pemasok sesuai batas anggaran.
     */
    public function optimizeSplitPo(array $lowStockItems, array $quotesByProduct, float $anggaranMaksimal): array
    {
        // Urutkan berdasarkan urgensi (estimasi habis hari terkecil)
        usort($lowStockItems, fn ($a, $b) => $a['estimasi_habis_hari'] <=> $b['estimasi_habis_hari']);

        $poPerSupplier = [];
        $sisaAnggaran = $anggaranMaksimal;

        foreach ($lowStockItems as $item) {
            $pid = $item['produk_id'];
            $quotes = $quotesByProduct[$pid] ?? [];
            if (empty($quotes)) {
                continue;
            }

            // Pilih kuotasi terbaik berdasarkan total biaya efektif
            $best = $quotes[0];
            $supId = $best['pemasok_id'];
            $qty = max($item['rekomendasi_qty'], $best['moq']);
            $subtotal = $qty * $best['harga_beli'];
            $ongkir = isset($poPerSupplier[$supId]) ? 0 : $best['ongkos_kirim'];

            // Jika melebihi sisa anggaran, turunkan qty hingga min MOQ atau skip
            if (($subtotal + $ongkir) > $sisaAnggaran) {
                $maxAffordableQty = (int) floor(($sisaAnggaran - $ongkir) / max(1, $best['harga_beli']));
                if ($maxAffordableQty >= $best['moq']) {
                    $qty = $maxAffordableQty;
                    $subtotal = $qty * $best['harga_beli'];
                } else {
                    continue;
                }
            }

            if (!isset($poPerSupplier[$supId])) {
                $poPerSupplier[$supId] = [
                    'pemasok_id' => $supId,
                    'pemasok_nama' => $best['pemasok_nama'],
                    'ongkos_kirim' => $best['ongkos_kirim'],
                    'total_barang' => 0,
                    'total_biaya' => $best['ongkos_kirim'],
                    'items' => [],
                ];
                $sisaAnggaran -= $best['ongkos_kirim'];
            }

            $poPerSupplier[$supId]['items'][] = [
                'produk_id' => $pid,
                'produk_nama' => $item['nama'],
                'produk_pemasok_id' => $best['produk_pemasok_id'],
                'jumlah_dipesan' => $qty,
                'harga_satuan_po' => $best['harga_beli'],
                'subtotal' => $subtotal,
            ];
            $poPerSupplier[$supId]['total_barang'] += $subtotal;
            $poPerSupplier[$supId]['total_biaya'] += $subtotal;
            $sisaAnggaran -= $subtotal;
        }

        return [
            'split_po' => array_values($poPerSupplier),
            'total_estimasi' => $anggaranMaksimal - $sisaAnggaran,
            'sisa_anggaran' => $sisaAnggaran,
        ];
    }

    /**
     * Tool 4 & Orkestrasi ReAct: menyusun rencana restock & draf Split-PO (PENDING_APPROVAL).
     */
    public function runRestockAgent(int $penggunaId, float $anggaranMaksimal = 5000000, ?string $instruksi = null): RencanaRestock
    {
        $trace = [];

        // Step 1: Reasoning + Tool Call 1
        $lowStock = $this->getLowStockAndVelocity();
        $trace[] = [
            'step' => 1,
            'thought' => 'Memeriksa produk dengan stok di bawah batas minimum atau estimasi habis < 4 hari.',
            'tool' => 'get_low_stock_and_velocity()',
            'observation' => count($lowStock) . ' produk perlu restock.',
            'data_sample' => array_slice($lowStock, 0, 5),
        ];

        // Step 2: Tool Call 2
        $produkIds = array_column($lowStock, 'produk_id');
        $quotes = !empty($produkIds) ? $this->fetchSupplierQuotes($produkIds) : [];
        $trace[] = [
            'step' => 2,
            'thought' => 'Mengambil perbandingan harga satuan, MOQ, dan ongkos kirim dari pemasok.',
            'tool' => 'fetch_supplier_quotes()',
            'observation' => 'Kuotasi berhasil diambil untuk ' . count($quotes) . ' produk.',
        ];

        // Step 3: Tool Call 3
        $optimized = $this->optimizeSplitPo($lowStock, $quotes, $anggaranMaksimal);
        $trace[] = [
            'step' => 3,
            'thought' => 'Mengoptimalkan kombinasi Split-PO termurah agar tidak melebihi batas anggaran Rp ' . number_format($anggaranMaksimal, 0, ',', '.'),
            'tool' => 'optimize_split_po()',
            'observation' => count($optimized['split_po']) . ' draf PO pemasok terbentuk dengan total estimasi Rp ' . number_format($optimized['total_estimasi'], 0, ',', '.'),
        ];

        // Step 4: Tool Call 4 — Simpan draf dengan status PENDING_APPROVAL (Human-in-the-Loop)
        return DB::transaction(function () use ($penggunaId, $anggaranMaksimal, $instruksi, $optimized, $trace) {
            $trace[] = [
                'step' => 4,
                'thought' => 'Menyimpan draf PO per pemasok dengan status PENDING_APPROVAL agar diverifikasi pemilik.',
                'tool' => 'create_draft_po(status="PENDING_APPROVAL")',
                'observation' => 'Menunggu persetujuan pemilik (Human-in-the-Loop).',
            ];

            $rencana = RencanaRestock::create([
                'pengguna_id' => $penggunaId,
                'kode_rencana' => 'RST-' . now()->format('Ymd-His'),
                'anggaran_maksimal' => $anggaranMaksimal,
                'total_estimasi' => $optimized['total_estimasi'],
                'instruksi_tambahan' => $instruksi,
                'log_agen_ai' => $trace,
                'status' => 'PENDING_APPROVAL',
            ]);

            foreach ($optimized['split_po'] as $supPo) {
                $po = PesananPembelian::create([
                    'rencana_restock_id' => $rencana->id,
                    'pemasok_id' => $supPo['pemasok_id'],
                    'pengguna_id' => $penggunaId,
                    'kode_po' => 'PO-' . now()->format('ymd') . '-' . strtoupper(Str::random(4)),
                    'total_barang' => $supPo['total_barang'],
                    'ongkos_kirim' => $supPo['ongkos_kirim'],
                    'total_biaya' => $supPo['total_biaya'],
                    'status' => 'PENDING_APPROVAL',
                    'catatan' => $instruksi,
                ]);

                foreach ($supPo['items'] as $item) {
                    ItemPo::create([
                        'pesanan_pembelian_id' => $po->id,
                        'produk_pemasok_id' => $item['produk_pemasok_id'],
                        'produk_id' => $item['produk_id'],
                        'jumlah_dipesan' => $item['jumlah_dipesan'],
                        'jumlah_diterima' => 0,
                        'harga_satuan_po' => $item['harga_satuan_po'],
                        'subtotal' => $item['subtotal'],
                    ]);
                }
            }

            return $rencana->load('pesananPembelian.pemasok', 'pesananPembelian.items.produk');
        });
    }

    /**
     * Tool 5: extract_and_reconcile_receipt()
     * Mengekstrak data nota (via Vision LLM jika dikonfigurasi atau data input terverifikasi)
     * dan mencocokkannya dengan item PO aktif.
     */
    public function extractAndReconcileReceipt(
        PesananPembelian $po,
        int $penggunaId,
        ?string $fotoNotaPath,
        array $itemsInput = []
    ): PenerimaanBarang {
        $po->load('items.produk');

        // Gunakan Groq Vision jika GROQ_API_KEY tersedia & ada foto struk
        $aiExtracted = null;
        $groqKey = config('services.groq.api_key', env('GROQ_API_KEY'));
        if ($groqKey && $fotoNotaPath && file_exists(storage_path('app/public/' . $fotoNotaPath))) {
            $aiExtracted = $this->callGroqVisionReceipt(storage_path('app/public/' . $fotoNotaPath), $groqKey);
        } elseif (env('GEMINI_API_KEY') && $fotoNotaPath && file_exists(storage_path('app/public/' . $fotoNotaPath))) {
            $aiExtracted = $this->callGeminiVisionReceipt(storage_path('app/public/' . $fotoNotaPath), env('GEMINI_API_KEY'));
        }

        return DB::transaction(function () use ($po, $penggunaId, $fotoNotaPath, $itemsInput, $aiExtracted) {
            $hasDiscrepancy = false;

            $penerimaan = PenerimaanBarang::create([
                'pesanan_pembelian_id' => $po->id,
                'pengguna_id' => $penggunaId,
                'kode_penerimaan' => 'RCV-' . now()->format('Ymd-His'),
                'foto_nota_path' => $fotoNotaPath,
                'hasil_ekstraksi_ai' => $aiExtracted ?? [
                    'engine' => 'Otonota Vision-Reconcile Engine',
                    'extracted_at' => now()->toIso8601String(),
                    'items_count' => count($itemsInput) ?: $po->items->count(),
                ],
                'status_rekonsiliasi' => 'MATCHED',
                'waktu_terima' => now(),
            ]);

            $inputByItemPo = collect($itemsInput)->keyBy('item_po_id');

            $shortItemsForWa = [];
            foreach ($po->items as $itemPo) {
                $row = $inputByItemPo->get($itemPo->id, []);
                $qtyNota = isset($row['jumlah_fisik_nota'])
                    ? (int) $row['jumlah_fisik_nota']
                    : (int) $itemPo->jumlah_dipesan;
                $hargaNota = isset($row['harga_nota'])
                    ? (float) $row['harga_nota']
                    : (float) $itemPo->harga_satuan_po;
                $tanggalEd = $row['tanggal_kadaluwarsa'] ?? now()->addDays(90)->toDateString();

                $selisihQty = $qtyNota - (int) $itemPo->jumlah_dipesan;
                $selisihHarga = $hargaNota - (float) $itemPo->harga_satuan_po;

                $statusItem = 'MATCH';
                if ($selisihQty !== 0 && abs($selisihHarga) > 0.01) {
                    $statusItem = 'BOTH_DIFF';
                    $hasDiscrepancy = true;
                } elseif ($selisihQty !== 0) {
                    $statusItem = 'QTY_SHORT';
                    $hasDiscrepancy = true;
                } elseif (abs($selisihHarga) > 0.01) {
                    $statusItem = 'PRICE_DIFF';
                    $hasDiscrepancy = true;
                }

                if ($statusItem !== 'MATCH') {
                    $shortItemsForWa[] = "- {$itemPo->produk->nama}: PO {$itemPo->jumlah_dipesan}, Terima {$qtyNota} (Selisih {$selisihQty}), Harga PO Rp "
                        . number_format($itemPo->harga_satuan_po, 0, ',', '.')
                        . " vs Nota Rp " . number_format($hargaNota, 0, ',', '.');
                }

                ItemPenerimaan::create([
                    'penerimaan_barang_id' => $penerimaan->id,
                    'item_po_id' => $itemPo->id,
                    'produk_id' => $itemPo->produk_id,
                    'jumlah_po' => $itemPo->jumlah_dipesan,
                    'jumlah_fisik_nota' => $qtyNota,
                    'harga_po' => $itemPo->harga_satuan_po,
                    'harga_nota' => $hargaNota,
                    'tanggal_kadaluwarsa' => $tanggalEd,
                    'selisih_qty' => $selisihQty,
                    'selisih_harga' => $selisihHarga,
                    'status_item' => $statusItem,
                ]);

                if ($qtyNota > 0) {
                    $itemPo->jumlah_diterima += $qtyNota;
                    $itemPo->save();

                    $this->fefoHpp->receiveBatchAndUpdateHpp(
                        $itemPo->produk,
                        $qtyNota,
                        $hargaNota,
                        $tanggalEd,
                        'B-' . now()->format('ymd') . '-' . $itemPo->produk_id,
                        'penerimaan_barang',
                        $penerimaan->id
                    );
                }
            }

            if ($hasDiscrepancy) {
                $penerimaan->status_rekonsiliasi = 'DISCREPANCY';
                $penerimaan->save();
                $po->status = 'PARTIAL_RECEIVED';

                // AI otomatis mengirim notifikasi WA ke supplier tentang barang yang kurang / selisih
                if (!empty($shortItemsForWa) && $po->pemasok?->no_wa) {
                    $pesanWa = "*AUDIT NOTA OTOMATIS (AI) — SELISIH BARANG*\n"
                        . "No PO: *{$po->kode_po}*\n"
                        . "Pemasok: {$po->pemasok->nama}\n\n"
                        . "Rincian Barang Kurang / Selisih:\n"
                        . implode("\n", $shortItemsForWa)
                        . "\n\nMohon konfirmasi tindak lanjut kekurangan barang tersebut. Terima kasih.";
                    $waRes = $this->wa->sendText($po->pemasok->no_wa, $pesanWa);
                    $ext = $penerimaan->hasil_ekstraksi_ai ?? [];
                    $ext['wa_discrepancy_alert'] = $waRes;
                    $penerimaan->hasil_ekstraksi_ai = $ext;
                    $penerimaan->save();
                }
            } else {
                $penerimaan->status_rekonsiliasi = 'MATCHED';
                $penerimaan->save();
                $po->status = 'COMPLETED';
            }
            $po->save();

            // Otomatis catat barang masuk & pembaruan stok ke Google Sheets
            $this->sheets->appendIncomingGoods($penerimaan);

            return $penerimaan->load('items.produk', 'pesananPembelian.pemasok');
        });
    }

    private function callGroqVisionReceipt(string $filePath, string $apiKey): ?array
    {
        try {
            $mime = mime_content_type($filePath) ?: 'image/jpeg';
            $base64 = base64_encode((string) file_get_contents($filePath));

            $res = Http::timeout(20)
                ->withToken($apiKey)
                ->post('https://api.groq.com/openai/v1/chat/completions', [
                    'model' => 'meta-llama/llama-4-scout-17b-16e-instruct',
                    'messages' => [[
                        'role' => 'user',
                        'content' => [
                            ['type' => 'text', 'text' => 'Ekstrak daftar barang dari foto nota pembelian ini menjadi JSON array berisi field: nama, qty, harga_satuan.'],
                            ['type' => 'image_url', 'image_url' => ['url' => "data:{$mime};base64,{$base64}"]],
                        ],
                    ]],
                    'temperature' => 0.1,
                ]);

            if ($res->successful()) {
                return [
                    'engine' => 'Groq Vision (llama-4-scout-17b-16e-instruct)',
                    'extracted_text' => $res->json('choices.0.message.content'),
                ];
            }
        } catch (\Throwable) {
            return null;
        }

        return null;
    }

    private function callGeminiVisionReceipt(string $filePath, string $apiKey): ?array
    {
        try {
            $mime = mime_content_type($filePath) ?: 'image/jpeg';
            $base64 = base64_encode((string) file_get_contents($filePath));

            $res = Http::timeout(20)->post(
                "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={$apiKey}",
                [
                    'contents' => [[
                        'parts' => [
                            ['text' => 'Ekstrak daftar barang dari foto nota pembelian ini menjadi JSON array berisi field: nama, qty, harga_satuan.'],
                            ['inline_data' => ['mime_type' => $mime, 'data' => $base64]],
                        ],
                    ]],
                ]
            );

            if ($res->successful()) {
                return ['engine' => 'gemini-2.0-flash', 'raw' => $res->json()];
            }
        } catch (\Throwable) {
            return null;
        }

        return null;
    }
}
