<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TransaksiPenjualan extends Model
{
    protected $table = 'transaksi_penjualan';

    protected $fillable = [
        'pengguna_id',
        'kode_transaksi',
        'total_item',
        'subtotal',
        'diskon',
        'biaya_admin',
        'total_bayar',
        'uang_diterima',
        'kembalian',
        'metode_bayar',
        'status_pembayaran',
        'midtrans_transaction_id',
        'qris_url',
        'qris_string',
        'no_wa_pelanggan',
        'waktu_transaksi',
    ];

    protected $casts = [
        'subtotal' => 'float',
        'diskon' => 'float',
        'biaya_admin' => 'float',
        'total_bayar' => 'float',
        'uang_diterima' => 'float',
        'kembalian' => 'float',
        'waktu_transaksi' => 'datetime',
    ];

    public function pengguna(): BelongsTo
    {
        return $this->belongsTo(Pengguna::class, 'pengguna_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(ItemPenjualan::class, 'transaksi_penjualan_id');
    }
}
