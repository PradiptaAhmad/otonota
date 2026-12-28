<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BatchStok extends Model
{
    protected $table = 'batch_stok';

    protected $fillable = [
        'produk_id',
        'kode_batch',
        'jumlah_awal',
        'jumlah_sisa',
        'harga_beli_satuan',
        'tanggal_kadaluwarsa',
        'tanggal_masuk',
    ];

    protected $casts = [
        'harga_beli_satuan' => 'float',
        'tanggal_kadaluwarsa' => 'date',
        'tanggal_masuk' => 'datetime',
    ];

    public function produk(): BelongsTo
    {
        return $this->belongsTo(Produk::class, 'produk_id');
    }
}
