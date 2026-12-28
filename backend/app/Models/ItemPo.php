<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ItemPo extends Model
{
    protected $table = 'item_po';

    protected $fillable = [
        'pesanan_pembelian_id',
        'produk_pemasok_id',
        'produk_id',
        'jumlah_dipesan',
        'jumlah_diterima',
        'harga_satuan_po',
        'subtotal',
    ];

    protected $casts = [
        'harga_satuan_po' => 'float',
        'subtotal' => 'float',
    ];

    public function pesananPembelian(): BelongsTo
    {
        return $this->belongsTo(PesananPembelian::class, 'pesanan_pembelian_id');
    }

    public function produkPemasok(): BelongsTo
    {
        return $this->belongsTo(ProdukPemasok::class, 'produk_pemasok_id');
    }

    public function produk(): BelongsTo
    {
        return $this->belongsTo(Produk::class, 'produk_id');
    }
}
