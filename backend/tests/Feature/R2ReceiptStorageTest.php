<?php

namespace Tests\Feature;

use App\Models\ItemPenerimaan;
use App\Models\ItemPenjualan;
use App\Models\Pemasok;
use App\Models\PenerimaanBarang;
use App\Models\Pengguna;
use App\Models\PesananPembelian;
use App\Models\Produk;
use App\Models\TransaksiPenjualan;
use App\Services\ReceiptStorageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class R2ReceiptStorageTest extends TestCase
{
    use RefreshDatabase;

    public function test_receipt_storage_service_stores_to_r2_preserving_format_and_size_limit(): void
    {
        Storage::fake('r2');

        $service = new ReceiptStorageService;
        $file = UploadedFile::fake()->create('nota-supplier.jpg', 120, 'image/jpeg');

        $result = $service->storeCompressedReceipt($file, 'nota');

        $this->assertSame('r2', $result['disk']);
        $this->assertSame('image/jpeg', $result['mime_type']);
        $this->assertStringEndsWith('.jpg', $result['path']);
        $this->assertLessThanOrEqual(500 * 1024, $result['stored_bytes']);
        Storage::disk('r2')->assertExists($result['path']);
    }

    public function test_penerimaan_7_day_default_and_combined_date_search_and_monthly_excel_report(): void
    {
        Storage::fake('r2');

        $pemilik = Pengguna::create([
            'nama' => 'Owner Test',
            'email' => 'owner@r2test.id',
            'password' => bcrypt('secret123'),
            'peran' => 'pemilik',
            'api_token' => 'tok_owner_r2_test',
            'aktif' => true,
        ]);

        $pemasok = Pemasok::create([
            'kode_pemasok' => 'SUP-R2',
            'nama' => 'PT Makmur R2',
            'no_wa' => '628123456',
        ]);

        $produk = Produk::create([
            'kode_barcode' => '899001122',
            'nama' => 'Beras Premium 5kg',
            'satuan' => 'sak',
            'harga_jual' => 75000,
            'hpp_rata_rata' => 60000,
            'stok_minimum' => 5,
            'aktif' => true,
        ]);

        $po = PesananPembelian::create([
            'pemasok_id' => $pemasok->id,
            'pengguna_id' => $pemilik->id,
            'kode_po' => 'PO-R2-100',
            'total_barang' => 600000,
            'total_biaya' => 600000,
            'status' => 'COMPLETED',
        ]);

        // Recent receipt (within 7 days)
        $recent = PenerimaanBarang::create([
            'pesanan_pembelian_id' => $po->id,
            'pengguna_id' => $pemilik->id,
            'kode_penerimaan' => 'RCV-RECENT',
            'foto_nota_path' => 'nota/recent.png',
            'status_rekonsiliasi' => 'MATCHED',
            'waktu_terima' => now()->subDays(2),
        ]);

        ItemPenerimaan::create([
            'penerimaan_barang_id' => $recent->id,
            'produk_id' => $produk->id,
            'jumlah_po' => 10,
            'jumlah_fisik_nota' => 10,
            'harga_po' => 60000,
            'harga_nota' => 60000,
            'status_item' => 'MATCH',
        ]);

        // Old receipt (20 days ago)
        PenerimaanBarang::create([
            'pesanan_pembelian_id' => $po->id,
            'pengguna_id' => $pemilik->id,
            'kode_penerimaan' => 'RCV-OLD',
            'foto_nota_path' => 'nota/old.png',
            'status_rekonsiliasi' => 'MATCHED',
            'waktu_terima' => now()->subDays(20),
        ]);

        // Default 7-day filter only returns RCV-RECENT and includes foto_nota_url
        $defaultRes = $this->getJson('/api/penerimaan', ['Authorization' => 'Bearer tok_owner_r2_test'])
            ->assertOk()
            ->json();

        $this->assertTrue($defaultRes['filter_applied']['default_7_days']);
        $this->assertCount(1, $defaultRes['penerimaan']);
        $this->assertSame('RCV-RECENT', $defaultRes['penerimaan'][0]['kode_penerimaan']);
        $this->assertNotEmpty($defaultRes['penerimaan'][0]['foto_nota_url']);

        // Combined filter (tahun + bulan + q) finds RCV-OLD
        $oldDate = now()->subDays(20);
        $filtered = $this->getJson(
            "/api/penerimaan?tahun={$oldDate->year}&bulan={$oldDate->month}&q=RCV-OLD",
            ['Authorization' => 'Bearer tok_owner_r2_test']
        )->assertOk()->json();

        $this->assertFalse($filtered['filter_applied']['default_7_days']);
        $this->assertCount(1, $filtered['penerimaan']);
        $this->assertSame('RCV-OLD', $filtered['penerimaan'][0]['kode_penerimaan']);

        // Monthly report & Excel export
        $trx = TransaksiPenjualan::create([
            'pengguna_id' => $pemilik->id,
            'kode_transaksi' => 'TRX-M1',
            'total_item' => 2,
            'subtotal' => 150000,
            'total_bayar' => 150000,
            'waktu_transaksi' => now(),
        ]);

        ItemPenjualan::create([
            'transaksi_penjualan_id' => $trx->id,
            'produk_id' => $produk->id,
            'jumlah' => 2,
            'harga_satuan' => 75000,
            'hpp_satuan' => 60000,
            'subtotal' => 150000,
        ]);

        $bulan = now()->month;
        $tahun = now()->year;

        $summary = $this->getJson("/api/laporan/bulanan?bulan={$bulan}&tahun={$tahun}", [
            'Authorization' => 'Bearer tok_owner_r2_test',
        ])->assertOk()->json();

        $this->assertSame(30000, (int) $summary['ringkasan']['total_laba']);
        $this->assertNotEmpty($summary['analisis_ai']['ringkasan_eksekutif']);

        $this->get("/api/laporan/bulanan/export?bulan={$bulan}&tahun={$tahun}", [
            'Authorization' => 'Bearer tok_owner_r2_test',
        ])
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.ms-excel; charset=UTF-8')
            ->assertSee('Beras Premium 5kg', false);
    }
}
