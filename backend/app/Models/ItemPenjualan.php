<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ItemPenjualan extends Model
{
    protected $table = 'item_penjualan';

    protected $fillable = [
        'transaksi_penjualan_id',
        'produk_id',
        'batch_stok_id',
        'jumlah',
        'harga_satuan',
        'hpp_satuan',
        'subtotal',
    ];

    protected $casts = [
        'harga_satuan' => 'float',
        'hpp_satuan' => 'float',
        'subtotal' => 'float',
    ];

    public function transaksi(): BelongsTo
    {
        return $this->belongsTo(TransaksiPenjualan::class, 'transaksi_penjualan_id');
    }

    public function produk(): BelongsTo
    {
        return $this->belongsTo(Produk::class, 'produk_id');
    }

    public function batchStok(): BelongsTo
    {
        return $this->belongsTo(BatchStok::class, 'batch_stok_id');
    }
}
