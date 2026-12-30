<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupplierQuote extends Model
{
    protected $fillable = [
        'supplier_id',
        'product_id',
        'unit_price',
        'moq',
        'shipping_cost',
        'source',
        'fetched_at',
    ];

    protected $casts = [
        'unit_price' => 'decimal:2',
        'moq' => 'integer',
        'shipping_cost' => 'decimal:2',
        'fetched_at' => 'datetime',
    ];

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
