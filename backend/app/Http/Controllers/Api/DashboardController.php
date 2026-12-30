<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BatchStok;
use App\Models\PenerimaanBarang;
use App\Models\PesananPembelian;
use App\Models\Produk;
use App\Models\RekomendasiHarga;
use App\Models\TransaksiPenjualan;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function index(): JsonResponse
    {
        $today = Carbon::today();
        $todayStats = TransaksiPenjualan::whereDate('waktu_transaksi', $today)
            ->selectRaw('COALESCE(SUM(total_bayar), 0) as omzet, COUNT(*) as jumlah')
            ->first();

        $omzetHariIni = (float) ($todayStats?->omzet ?? 0);
        $transaksiHariIni = (int) ($todayStats?->jumlah ?? 0);

        $stockStats = DB::table('produk')
            ->leftJoin('batch_stok', 'batch_stok.produk_id', '=', 'produk.id')
            ->where('produk.aktif', true)
            ->groupBy('produk.id', 'produk.stok_minimum')
            ->selectRaw('produk.id, produk.stok_minimum, COALESCE(SUM(batch_stok.jumlah_sisa), 0) as total_stok')
            ->get();

        $totalProduk = $stockStats->count();
        $stokMenipis = $stockStats->filter(fn ($row) => (int) $row->total_stok <= (int) $row->stok_minimum)->count();

        // Peringatan FEFO: batch sisa > 0 dengan tanggal kedaluwarsa <= 30 hari dari sekarang
        $fefoAlerts = BatchStok::with('produk:id,nama,kategori')
            ->select(['id', 'kode_batch', 'produk_id', 'jumlah_sisa', 'tanggal_kadaluwarsa'])
            ->where('jumlah_sisa', '>', 0)
            ->whereNotNull('tanggal_kadaluwarsa')
            ->whereDate('tanggal_kadaluwarsa', '<=', Carbon::now()->addDays(30))
            ->orderBy('tanggal_kadaluwarsa', 'asc')
            ->get()
            ->map(function ($b) {
                $sisaHari = Carbon::today()->diffInDays($b->tanggal_kadaluwarsa, false);

                return [
                    'batch_id' => $b->id,
                    'kode_batch' => $b->kode_batch,
                    'produk_id' => $b->produk_id,
                    'produk_nama' => $b->produk?->nama,
                    'kategori' => $b->produk?->kategori,
                    'jumlah_sisa' => $b->jumlah_sisa,
                    'tanggal_kadaluwarsa' => $b->tanggal_kadaluwarsa->toDateString(),
                    'sisa_hari' => $sisaHari,
                ];
            });

        $poMenunggu = PesananPembelian::where('status', 'PENDING_APPROVAL')->count();
        $selisihNota = PenerimaanBarang::where('status_rekonsiliasi', 'DISCREPANCY')->count();
        $marginAlert = RekomendasiHarga::where('status', 'PENDING_APPROVAL')->count();

        return response()->json([
            'ringkasan' => [
                'omzet_hari_ini' => $omzetHariIni,
                'transaksi_hari_ini' => $transaksiHariIni,
                'total_produk' => $totalProduk,
                'stok_menipis' => $stokMenipis,
                'fefo_alert_count' => $fefoAlerts->count(),
                'po_menunggu_approval' => $poMenunggu,
                'selisih_nota_pending' => $selisihNota,
                'margin_alert_pending' => $marginAlert,
            ],
            'fefo_alerts' => $fefoAlerts,
            'transaksi_terbaru' => TransaksiPenjualan::with('pengguna:id,nama')
                ->orderByDesc('waktu_transaksi')
                ->limit(5)
                ->get(),
        ]);
    }
}
