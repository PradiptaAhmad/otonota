<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MarginAlert extends Model
{
    protected $fillable = [
        'product_id',
        'old_hpp',
        'new_hpp',
        'current_selling_price',
        'current_margin_pct',
        'suggested_selling_price',
        'status',
        'decided_by',
        'decided_at',
    ];

    protected $casts = [
        'old_hpp' => 'decimal:2',
        'new_hpp' => 'decimal:2',
        'current_selling_price' => 'decimal:2',
        'current_margin_pct' => 'decimal:2',
        'suggested_selling_price' => 'decimal:2',
        'decided_at' => 'datetime',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }
}
