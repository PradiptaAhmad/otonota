<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Produk extends Model
{
    protected $table = 'produk';

    protected $fillable = [
        'kode_barcode',
        'nama',
        'kategori',
        'satuan',
        'gambar_url',
        'harga_jual',
        'hpp_rata_rata',
        'margin_minimum_persen',
        'stok_minimum',
        'kecepatan_jual_harian',
        'perlu_batch_ed',
        'aktif',
    ];

    protected $casts = [
        'harga_jual' => 'float',
        'hpp_rata_rata' => 'float',
        'margin_minimum_persen' => 'float',
        'kecepatan_jual_harian' => 'float',
        'perlu_batch_ed' => 'boolean',
        'aktif' => 'boolean',
    ];

    public function batches(): HasMany
    {
        return $this->hasMany(BatchStok::class, 'produk_id');
    }

    public function produkPemasok(): HasMany
    {
        return $this->hasMany(ProdukPemasok::class, 'produk_id');
    }

    public function mutasi(): HasMany
    {
        return $this->hasMany(MutasiStok::class, 'produk_id');
    }

    public function rekomendasiHarga(): HasMany
    {
        return $this->hasMany(RekomendasiHarga::class, 'produk_id');
    }

    public function getTotalStokAttribute(): int
    {
        return (int) $this->batches()->sum('jumlah_sisa');
    }

    public function getMarginPersenAttribute(): float
    {
        if ($this->harga_jual <= 0) {
            return 0.0;
        }
        return round((($this->harga_jual - $this->hpp_rata_rata) / $this->harga_jual) * 100, 2);
    }
}
