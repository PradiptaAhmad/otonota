<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PesananPembelian extends Model
{
    protected $table = 'pesanan_pembelian';

    protected $fillable = [
        'rencana_restock_id',
        'pemasok_id',
        'pengguna_id',
        'kode_po',
        'total_barang',
        'ongkos_kirim',
        'total_biaya',
        'status',
        'disetujui_pada',
        'dikirim_wa_pada',
        'catatan',
    ];

    protected $casts = [
        'total_barang' => 'float',
        'ongkos_kirim' => 'float',
        'total_biaya' => 'float',
        'disetujui_pada' => 'datetime',
        'dikirim_wa_pada' => 'datetime',
    ];

    public function rencanaRestock(): BelongsTo
    {
        return $this->belongsTo(RencanaRestock::class, 'rencana_restock_id');
    }

    public function pemasok(): BelongsTo
    {
        return $this->belongsTo(Pemasok::class, 'pemasok_id');
    }

    public function pengguna(): BelongsTo
    {
        return $this->belongsTo(Pengguna::class, 'pengguna_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(ItemPo::class, 'pesanan_pembelian_id');
    }

    public function penerimaan(): HasMany
    {
        return $this->hasMany(PenerimaanBarang::class, 'pesanan_pembelian_id');
    }
}
