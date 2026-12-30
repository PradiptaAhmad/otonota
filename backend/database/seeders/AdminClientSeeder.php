<?php

namespace Database\Seeders;

use App\Models\Pengguna;
use App\Models\Role;
use App\Models\Store;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class AdminClientSeeder extends Seeder
{
    /**
     * Memasukkan akun Admin Client (pemilik) yang sudah ada ke tabel stores + users
     * (HANYA akun admin, tanpa akun kasir/gudang agar admin toko mengatur pegawainya sendiri).
     */
    public function run(): void
    {
        $store = Store::firstOrCreate(
            ['name' => 'Toko Otonota Utama'],
            [
                'address' => 'Gerai Utama Otonota',
                'default_min_margin_pct' => 15.00,
                'default_restock_budget' => 5000000,
                'ai_limit_remaining' => 1000000,
                'enabled_features' => array_fill_keys(array_keys(Store::FEATURE_CATALOG), true),
                'admin_disabled_features' => [],
            ]
        );

        Role::firstOrCreate(
            ['store_id' => $store->id, 'slug' => 'kasir'],
            [
                'name' => 'Kasir',
                'description' => 'Akses kasir POS',
                'permissions' => ['grants' => 'pos'],
                'is_system' => true,
            ]
        );

        Role::firstOrCreate(
            ['store_id' => $store->id, 'slug' => 'gudang'],
            [
                'name' => 'Gudang',
                'description' => 'Akses penerimaan barang & kelola produk',
                'permissions' => ['grants' => 'penerimaan,kelola-produk,pos'],
                'is_system' => true,
            ]
        );

        $existingAdmins = Pengguna::where('peran', 'pemilik')->get();

        if ($existingAdmins->isEmpty()) {
            User::updateOrCreate(
                ['email' => 'pemilik@otonota.id'],
                [
                    'store_id' => $store->id,
                    'name' => 'Rizkyan (Pemilik)',
                    'password' => Hash::make('otonota123'),
                    'role' => 'OWNER',
                    'is_active' => true,
                ]
            );

            return;
        }

        foreach ($existingAdmins as $idx => $admin) {
            $targetStore = $idx === 0 ? $store : Store::firstOrCreate(
                ['name' => "Toko {$admin->nama}"],
                [
                    'ai_limit_remaining' => 1000000,
                    'enabled_features' => array_fill_keys(array_keys(Store::FEATURE_CATALOG), true),
                    'admin_disabled_features' => [],
                ]
            );

            User::updateOrCreate(
                ['email' => $admin->email],
                [
                    'store_id' => $targetStore->id,
                    'name' => $admin->nama,
                    'password' => $admin->password,
                    'role' => 'OWNER',
                    'is_active' => (bool) $admin->aktif,
                ]
            );
        }
    }
}
