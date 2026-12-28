<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RencanaRestock extends Model
{
    protected $table = 'rencana_restock';

    protected $fillable = [
        'pengguna_id',
        'kode_rencana',
        'anggaran_maksimal',
        'total_estimasi',
        'instruksi_tambahan',
        'log_agen_ai',
        'status',
    ];

    protected $casts = [
        'anggaran_maksimal' => 'float',
        'total_estimasi' => 'float',
        'log_agen_ai' => 'array',
    ];

    public function pengguna(): BelongsTo
    {
        return $this->belongsTo(Pengguna::class, 'pengguna_id');
    }

    public function pesananPembelian(): HasMany
    {
        return $this->hasMany(PesananPembelian::class, 'rencana_restock_id');
    }
}
