<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ItemPenerimaan extends Model
{
    protected $table = 'item_penerimaan';

    protected $fillable = [
        'penerimaan_barang_id',
        'item_po_id',
        'produk_id',
        'jumlah_po',
        'jumlah_fisik_nota',
        'harga_po',
        'harga_nota',
        'tanggal_kadaluwarsa',
        'selisih_qty',
        'selisih_harga',
        'status_item',
    ];

    protected $casts = [
        'harga_po' => 'float',
        'harga_nota' => 'float',
        'selisih_harga' => 'float',
        'tanggal_kadaluwarsa' => 'date',
    ];

    public function penerimaanBarang(): BelongsTo
    {
        return $this->belongsTo(PenerimaanBarang::class, 'penerimaan_barang_id');
    }

    public function itemPo(): BelongsTo
    {
        return $this->belongsTo(ItemPo::class, 'item_po_id');
    }

    public function produk(): BelongsTo
    {
        return $this->belongsTo(Produk::class, 'produk_id');
    }
}
