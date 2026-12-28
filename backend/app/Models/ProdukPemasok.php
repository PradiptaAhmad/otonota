<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProdukPemasok extends Model
{
    protected $table = 'produk_pemasok';

    protected $fillable = [
        'produk_id',
        'pemasok_id',
        'harga_beli',
        'moq',
        'ongkos_kirim',
        'prioritas',
    ];

    protected $casts = [
        'harga_beli' => 'float',
        'ongkos_kirim' => 'float',
    ];

    public function produk(): BelongsTo
    {
        return $this->belongsTo(Produk::class, 'produk_id');
    }

    public function pemasok(): BelongsTo
    {
        return $this->belongsTo(Pemasok::class, 'pemasok_id');
    }
}
