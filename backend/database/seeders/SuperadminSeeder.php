<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class SuperadminSeeder extends Seeder
{
    public function run(): void
    {
        User::updateOrCreate(
            ['email' => 'otonota@otonota.id'],
            [
                'store_id' => null,
                'name' => 'otonota',
                'password' => Hash::make('Otonotaku2027'),
                'role' => 'SUPERADMIN',
            ]
        );
    }
}
