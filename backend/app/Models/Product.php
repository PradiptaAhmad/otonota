<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'store_id',
        'barcode',
        'name',
        'unit',
        'selling_price',
        'current_hpp',
        'min_margin_pct',
        'reorder_point',
        'is_active',
    ];

    protected $casts = [
        'selling_price' => 'decimal:2',
        'current_hpp' => 'decimal:2',
        'min_margin_pct' => 'decimal:2',
        'reorder_point' => 'integer',
        'is_active' => 'boolean',
    ];

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function batches(): HasMany
    {
        return $this->hasMany(ProductBatch::class);
    }

    public function supplierQuotes(): HasMany
    {
        return $this->hasMany(SupplierQuote::class);
    }

    public function marginAlerts(): HasMany
    {
        return $this->hasMany(MarginAlert::class);
    }
}
