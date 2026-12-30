<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Pemasok extends Model
{
    protected $table = 'pemasok';

    protected $fillable = [
        'kode_pemasok',
        'nama',
        'no_wa',
        'email',
        'alamat',
        'ongkos_kirim_default',
        'lead_time_hari',
        'api_endpoint',
        'aktif',
    ];

    protected $casts = [
        'ongkos_kirim_default' => 'float',
        'aktif' => 'boolean',
    ];

    public function produkPemasok(): HasMany
    {
        return $this->hasMany(ProdukPemasok::class, 'pemasok_id');
    }

    public function pesananPembelian(): HasMany
    {
        return $this->hasMany(PesananPembelian::class, 'pemasok_id');
    }
}
