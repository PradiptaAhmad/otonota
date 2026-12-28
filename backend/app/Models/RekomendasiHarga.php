<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RekomendasiHarga extends Model
{
    protected $table = 'rekomendasi_harga';

    protected $fillable = [
        'produk_id',
        'hpp_lama',
        'hpp_baru',
        'harga_jual_lama',
        'margin_saat_ini_persen',
        'margin_minimum_persen',
        'harga_jual_disarankan',
        'status',
        'disetujui_oleh',
        'disetujui_pada',
    ];

    protected $casts = [
        'hpp_lama' => 'float',
        'hpp_baru' => 'float',
        'harga_jual_lama' => 'float',
        'margin_saat_ini_persen' => 'float',
        'margin_minimum_persen' => 'float',
        'harga_jual_disarankan' => 'float',
        'disetujui_pada' => 'datetime',
    ];

    public function produk(): BelongsTo
    {
        return $this->belongsTo(Produk::class, 'produk_id');
    }

    public function penyetuju(): BelongsTo
    {
        return $this->belongsTo(Pengguna::class, 'disetujui_oleh');
    }
}
