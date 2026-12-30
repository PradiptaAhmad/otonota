<?php

namespace App\Services;

use App\Models\BatchStok;
use App\Models\MutasiStok;
use App\Models\Produk;
use App\Models\RekomendasiHarga;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class FefoHppService
{
    /**
     * Potong stok menggunakan metode FEFO (First Expired, First Out).
     * Mengembalikan array potongan per batch.
     */
    public function deductStockFefo(
        Produk $produk,
        int $qty,
        string $referensiTipe,
        int $referensiId,
        ?string $catatan = null
    ): array {
        return DB::transaction(function () use ($produk, $qty, $referensiTipe, $referensiId, $catatan) {
            $batches = BatchStok::where('produk_id', $produk->id)
                ->where('jumlah_sisa', '>', 0)
                ->orderByRaw('tanggal_kadaluwarsa ASC NULLS LAST')
                ->orderBy('id', 'asc')
                ->lockForUpdate()
                ->get();

            $totalTersedia = (int) $batches->sum('jumlah_sisa');
            if ($totalTersedia < $qty) {
                throw new RuntimeException(
                    "Stok {$produk->nama} tidak mencukupi (tersedia {$totalTersedia}, diminta {$qty})."
                );
            }

            $sisaPermintaan = $qty;
            $stokBerjalan = $totalTersedia;
            $potongan = [];

            foreach ($batches as $batch) {
                if ($sisaPermintaan <= 0) {
                    break;
                }

                $ambil = min((int) $batch->jumlah_sisa, $sisaPermintaan);
                $stokSebelum = $stokBerjalan;
                $stokSesudah = $stokBerjalan - $ambil;

                $batch->jumlah_sisa -= $ambil;
                $batch->save();

                MutasiStok::create([
                    'produk_id' => $produk->id,
                    'batch_stok_id' => $batch->id,
                    'jenis_mutasi' => 'keluar_pos',
                    'jumlah' => -$ambil,
                    'stok_sebelum' => $stokSebelum,
                    'stok_sesudah' => $stokSesudah,
                    'referensi_tipe' => $referensiTipe,
                    'referensi_id' => $referensiId,
                    'catatan' => $catatan ?? "FEFO batch {$batch->kode_batch}",
                ]);

                $potongan[] = [
                    'batch_stok_id' => $batch->id,
                    'kode_batch' => $batch->kode_batch,
                    'tanggal_kadaluwarsa' => $batch->tanggal_kadaluwarsa?->toDateString(),
                    'jumlah' => $ambil,
                ];

                $stokBerjalan = $stokSesudah;
                $sisaPermintaan -= $ambil;
            }

            // Perbarui kecepatan jual harian secara bertahap (EMA ringan)
            $produk->kecepatan_jual_harian = round(
                ($produk->kecepatan_jual_harian * 0.85) + ($qty * 0.15),
                2
            );
            $produk->save();

            return $potongan;
        });
    }

    /**
     * Terima batch stok baru, hitung ulang HPP Moving Average, dan cek proteksi margin.
     */
    public function receiveBatchAndUpdateHpp(
        Produk $produk,
        int $qtyMasuk,
        float $hargaBaru,
        ?string $tanggalKadaluwarsa,
        string $kodeBatch,
        string $referensiTipe,
        int $referensiId
    ): array {
        return DB::transaction(function () use (
            $produk,
            $qtyMasuk,
            $hargaBaru,
            $tanggalKadaluwarsa,
            $kodeBatch,
            $referensiTipe,
            $referensiId
        ) {
            $stokLama = (int) BatchStok::where('produk_id', $produk->id)->sum('jumlah_sisa');
            $hppLama = (float) $produk->hpp_rata_rata;
            $totalStok = $stokLama + $qtyMasuk;

            // Rumus Moving Average HPP sesuai laporan:
            // HPPBaru = ((stok_lama * hpp_lama) + (qty_masuk * harga_baru)) / total_stok
            $hppBaru = $totalStok > 0
                ? round((($stokLama * $hppLama) + ($qtyMasuk * $hargaBaru)) / $totalStok, 2)
                : $hargaBaru;

            $batch = BatchStok::create([
                'produk_id' => $produk->id,
                'kode_batch' => $kodeBatch,
                'jumlah_awal' => $qtyMasuk,
                'jumlah_sisa' => $qtyMasuk,
                'harga_beli_satuan' => $hargaBaru,
                'tanggal_kadaluwarsa' => $tanggalKadaluwarsa,
                'tanggal_masuk' => now(),
            ]);

            MutasiStok::create([
                'produk_id' => $produk->id,
                'batch_stok_id' => $batch->id,
                'jenis_mutasi' => 'masuk_po',
                'jumlah' => $qtyMasuk,
                'stok_sebelum' => $stokLama,
                'stok_sesudah' => $totalStok,
                'referensi_tipe' => $referensiTipe,
                'referensi_id' => $referensiId,
                'catatan' => "Penerimaan batch {$kodeBatch} @ Rp " . number_format($hargaBaru, 0, ',', '.'),
            ]);

            $produk->hpp_rata_rata = $hppBaru;
            $produk->save();

            $rekomendasi = null;
            if ($produk->harga_jual > 0) {
                $marginPersen = round((($produk->harga_jual - $hppBaru) / $produk->harga_jual) * 100, 2);
                if ($marginPersen < $produk->margin_minimum_persen) {
                    $targetFactor = max(0.05, 1 - ($produk->margin_minimum_persen / 100));
                    $hargaDisarankan = ceil(($hppBaru / $targetFactor) / 500) * 500;

                    $rekomendasi = RekomendasiHarga::create([
                        'produk_id' => $produk->id,
                        'hpp_lama' => $hppLama,
                        'hpp_baru' => $hppBaru,
                        'harga_jual_lama' => $produk->harga_jual,
                        'margin_saat_ini_persen' => $marginPersen,
                        'margin_minimum_persen' => $produk->margin_minimum_persen,
                        'harga_jual_disarankan' => $hargaDisarankan,
                        'status' => 'PENDING_APPROVAL',
                    ]);
                }
            }

            return [
                'batch' => $batch,
                'hpp_lama' => $hppLama,
                'hpp_baru' => $hppBaru,
                'rekomendasi_harga' => $rekomendasi,
            ];
        });
    }
}
