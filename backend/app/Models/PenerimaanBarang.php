<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PenerimaanBarang extends Model
{
    protected $table = 'penerimaan_barang';

    protected $fillable = [
        'pesanan_pembelian_id',
        'pengguna_id',
        'kode_penerimaan',
        'foto_nota_path',
        'hasil_ekstraksi_ai',
        'status_rekonsiliasi',
        'opsi_barang_kurang',
        'catatan',
        'waktu_terima',
    ];

    protected $casts = [
        'hasil_ekstraksi_ai' => 'array',
        'waktu_terima' => 'datetime',
    ];

    public function pesananPembelian(): BelongsTo
    {
        return $this->belongsTo(PesananPembelian::class, 'pesanan_pembelian_id');
    }

    public function pengguna(): BelongsTo
    {
        return $this->belongsTo(Pengguna::class, 'pengguna_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(ItemPenerimaan::class, 'penerimaan_barang_id');
    }
}
