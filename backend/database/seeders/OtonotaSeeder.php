<?php

namespace Database\Seeders;

use App\Models\BatchStok;
use App\Models\Pemasok;
use App\Models\Pengguna;
use App\Models\Produk;
use App\Models\ProdukPemasok;
use App\Models\UsersRole;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class OtonotaSeeder extends Seeder
{
    public function run(): void
    {
        // 0. UsersRole (id: uuid, nama: varchar, grants: comma-separated liststr)
        $rolePemilik = UsersRole::updateOrCreate(
            ['nama' => 'pemilik'],
            ['grants' => 'pos,dashboard,restock,penerimaan,kelola-produk,margin,pegawai']
        );
        $roleKasir = UsersRole::updateOrCreate(
            ['nama' => 'kasir'],
            ['grants' => 'pos']
        );
        $roleGudang = UsersRole::updateOrCreate(
            ['nama' => 'gudang'],
            ['grants' => 'penerimaan,kelola-produk,pos']
        );

        // 1. Pengguna (Pemilik, Kasir, Gudang)
        Pengguna::updateOrCreate(
            ['email' => 'pemilik@otonota.id'],
            [
                'usersrole_id' => $rolePemilik->id,
                'nama' => 'Rizkyan (Pemilik)',
                'password' => Hash::make('otonota123'),
                'no_wa' => '6285231655732',
                'peran' => 'pemilik',
                'api_token' => 'oto_pemilik_' . Str::random(32),
                'aktif' => true,
            ]
        );

        Pengguna::updateOrCreate(
            ['email' => 'kasir@otonota.id'],
            [
                'usersrole_id' => $roleKasir->id,
                'nama' => 'Siti (Kasir)',
                'password' => Hash::make('otonota123'),
                'no_wa' => '6281234567890',
                'peran' => 'kasir',
                'api_token' => 'oto_kasir_' . Str::random(32),
                'aktif' => true,
            ]
        );

        Pengguna::updateOrCreate(
            ['email' => 'gudang@otonota.id'],
            [
                'usersrole_id' => $roleGudang->id,
                'nama' => 'Budi (Gudang)',
                'password' => Hash::make('otonota123'),
                'no_wa' => '6281298765432',
                'peran' => 'gudang',
                'api_token' => 'oto_gudang_' . Str::random(32),
                'aktif' => true,
            ]
        );

        // 2. Pemasok Multi-Supplier
        $supA = Pemasok::updateOrCreate(
            ['kode_pemasok' => 'SUP-FRZ'],
            [
                'nama' => 'PT Segar Beku Nusantara',
                'no_wa' => '6285231655732',
                'email' => 'order@segarbeku.id',
                'alamat' => 'Jl. Rungkut Industri No. 12, Surabaya',
                'ongkos_kirim_default' => 25000,
                'lead_time_hari' => 1,
                'api_endpoint' => 'simulator://segarbeku',
                'aktif' => true,
            ]
        );

        $supB = Pemasok::updateOrCreate(
            ['kode_pemasok' => 'SUP-DPR'],
            [
                'nama' => 'CV Dapur Makmur Jaya',
                'no_wa' => '6285231655732',
                'email' => 'sales@dapurmakmur.id',
                'alamat' => 'Jl. Margomulyo Indah Blok B-4, Surabaya',
                'ongkos_kirim_default' => 15000,
                'lead_time_hari' => 1,
                'api_endpoint' => 'simulator://dapurmakmur',
                'aktif' => true,
            ]
        );

        $supC = Pemasok::updateOrCreate(
            ['kode_pemasok' => 'SUP-GRO'],
            [
                'nama' => 'UD Grosir Pangan Mandiri',
                'no_wa' => '6285231655732',
                'email' => 'grosir@panganmandiri.id',
                'alamat' => 'Pasar Induk Osowilangun, Surabaya',
                'ongkos_kirim_default' => 30000,
                'lead_time_hari' => 2,
                'api_endpoint' => 'simulator://panganmandiri',
                'aktif' => true,
            ]
        );

        // 3. Produk UMKM (Frozen, Bahan Dapur, Sembako, Minuman)
        $produkList = [
            [
                'kode_barcode' => '8991001001',
                'nama' => 'Nugget Ayam Fiesta 500g',
                'kategori' => 'frozen',
                'satuan' => 'pack',
                'gambar_url' => '/images/products/nugget.svg',
                'harga_jual' => 45000,
                'hpp_rata_rata' => 36000,
                'margin_minimum_persen' => 15,
                'stok_minimum' => 12,
                'kecepatan_jual_harian' => 4.5,
                'batches' => [
                    ['kode' => 'B-NUG-01', 'qty' => 4, 'hpp' => 35000, 'ed_days' => 14], // FEFO Alert (<30 hari)
                    ['kode' => 'B-NUG-02', 'qty' => 5, 'hpp' => 36800, 'ed_days' => 90],
                ],
                'quotes' => [
                    [$supA->id, 35500, 5, 25000, 1],
                    [$supC->id, 36500, 3, 30000, 2],
                ],
            ],
            [
                'kode_barcode' => '8991001002',
                'nama' => 'Sosis Sapi Bratwurst 500g',
                'kategori' => 'frozen',
                'satuan' => 'pack',
                'gambar_url' => '/images/products/sosis.svg',
                'harga_jual' => 52000,
                'hpp_rata_rata' => 41000,
                'margin_minimum_persen' => 15,
                'stok_minimum' => 10,
                'kecepatan_jual_harian' => 3.2,
                'batches' => [
                    ['kode' => 'B-SOS-01', 'qty' => 6, 'hpp' => 41000, 'ed_days' => 22], // FEFO Alert
                ],
                'quotes' => [
                    [$supA->id, 40500, 5, 25000, 1],
                    [$supC->id, 42000, 2, 30000, 2],
                ],
            ],
            [
                'kode_barcode' => '8991001003',
                'nama' => 'Bakso Ikan Cedea 500g',
                'kategori' => 'frozen',
                'satuan' => 'pack',
                'gambar_url' => '/images/products/bakso.svg',
                'harga_jual' => 34000,
                'hpp_rata_rata' => 26500,
                'margin_minimum_persen' => 18,
                'stok_minimum' => 10,
                'kecepatan_jual_harian' => 2.8,
                'batches' => [
                    ['kode' => 'B-BKS-01', 'qty' => 15, 'hpp' => 26500, 'ed_days' => 120],
                ],
                'quotes' => [
                    [$supA->id, 26000, 5, 25000, 1],
                ],
            ],
            [
                'kode_barcode' => '8991002001',
                'nama' => 'Minyak Goreng Bimoli 2L',
                'kategori' => 'bahan_dapur',
                'satuan' => 'pouch',
                'gambar_url' => '/images/products/minyak.svg',
                'harga_jual' => 38500,
                'hpp_rata_rata' => 33000,
                'margin_minimum_persen' => 12,
                'stok_minimum' => 15,
                'kecepatan_jual_harian' => 6.0,
                'batches' => [
                    ['kode' => 'B-MYK-01', 'qty' => 8, 'hpp' => 33000, 'ed_days' => 240], // Stok menipis (<15)
                ],
                'quotes' => [
                    [$supB->id, 32500, 6, 15000, 1],
                    [$supC->id, 32000, 12, 30000, 2],
                ],
            ],
            [
                'kode_barcode' => '8991002002',
                'nama' => 'Kecap Manis Bango 520ml',
                'kategori' => 'bahan_dapur',
                'satuan' => 'pouch',
                'gambar_url' => '/images/products/kecap.svg',
                'harga_jual' => 24500,
                'hpp_rata_rata' => 19500,
                'margin_minimum_persen' => 15,
                'stok_minimum' => 12,
                'kecepatan_jual_harian' => 3.5,
                'batches' => [
                    ['kode' => 'B-KCP-01', 'qty' => 18, 'hpp' => 19500, 'ed_days' => 300],
                ],
                'quotes' => [
                    [$supB->id, 19200, 6, 15000, 1],
                    [$supC->id, 19800, 4, 30000, 2],
                ],
            ],
            [
                'kode_barcode' => '8991002003',
                'nama' => 'Tepung Terigu Segitiga Biru 1kg',
                'kategori' => 'bahan_dapur',
                'satuan' => 'pack',
                'gambar_url' => '/images/products/tepung.svg',
                'harga_jual' => 14500,
                'hpp_rata_rata' => 11500,
                'margin_minimum_persen' => 15,
                'stok_minimum' => 20,
                'kecepatan_jual_harian' => 5.0,
                'batches' => [
                    ['kode' => 'B-TPG-01', 'qty' => 7, 'hpp' => 11500, 'ed_days' => 19], // Stok menipis + FEFO Alert
                ],
                'quotes' => [
                    [$supB->id, 11200, 10, 15000, 1],
                    [$supC->id, 11000, 20, 30000, 2],
                ],
            ],
            [
                'kode_barcode' => '8991003001',
                'nama' => 'Beras Premium Pandan Wangi 5kg',
                'kategori' => 'sembako',
                'satuan' => 'karung',
                'gambar_url' => '/images/products/beras.svg',
                'harga_jual' => 76000,
                'hpp_rata_rata' => 66000,
                'margin_minimum_persen' => 10,
                'stok_minimum' => 10,
                'kecepatan_jual_harian' => 2.5,
                'batches' => [
                    ['kode' => 'B-BRS-01', 'qty' => 5, 'hpp' => 66000, 'ed_days' => 180], // Stok menipis
                ],
                'quotes' => [
                    [$supC->id, 65000, 5, 30000, 1],
                    [$supB->id, 66500, 3, 15000, 2],
                ],
            ],
            [
                'kode_barcode' => '8991004001',
                'nama' => 'Susu UHT Full Cream 1L',
                'kategori' => 'minuman',
                'satuan' => 'kotak',
                'gambar_url' => '/images/products/susu.svg',
                'harga_jual' => 21000,
                'hpp_rata_rata' => 16800,
                'margin_minimum_persen' => 15,
                'stok_minimum' => 12,
                'kecepatan_jual_harian' => 4.0,
                'batches' => [
                    ['kode' => 'B-SSU-01', 'qty' => 14, 'hpp' => 16800, 'ed_days' => 75],
                ],
                'quotes' => [
                    [$supB->id, 16500, 6, 15000, 1],
                    [$supC->id, 16900, 6, 30000, 2],
                ],
            ],
        ];

        foreach ($produkList as $item) {
            $produk = Produk::updateOrCreate(
                ['kode_barcode' => $item['kode_barcode']],
                [
                    'nama' => $item['nama'],
                    'kategori' => $item['kategori'],
                    'satuan' => $item['satuan'],
                    'gambar_url' => $item['gambar_url'],
                    'harga_jual' => $item['harga_jual'],
                    'hpp_rata_rata' => $item['hpp_rata_rata'],
                    'margin_minimum_persen' => $item['margin_minimum_persen'],
                    'stok_minimum' => $item['stok_minimum'],
                    'kecepatan_jual_harian' => $item['kecepatan_jual_harian'],
                    'perlu_batch_ed' => true,
                    'aktif' => true,
                ]
            );

            foreach ($item['batches'] as $b) {
                BatchStok::updateOrCreate(
                    ['produk_id' => $produk->id, 'kode_batch' => $b['kode']],
                    [
                        'jumlah_awal' => $b['qty'],
                        'jumlah_sisa' => $b['qty'],
                        'harga_beli_satuan' => $b['hpp'],
                        'tanggal_kadaluwarsa' => Carbon::now()->addDays($b['ed_days'])->toDateString(),
                        'tanggal_masuk' => Carbon::now()->subDays(5),
                    ]
                );
            }

            foreach ($item['quotes'] as $q) {
                ProdukPemasok::updateOrCreate(
                    ['produk_id' => $produk->id, 'pemasok_id' => $q[0]],
                    [
                        'harga_beli' => $q[1],
                        'moq' => $q[2],
                        'ongkos_kirim' => $q[3],
                        'prioritas' => $q[4],
                    ]
                );
            }
        }
    }
}
