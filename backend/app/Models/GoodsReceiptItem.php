<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GoodsReceiptItem extends Model
{
    protected $fillable = [
        'receipt_id',
        'po_item_id',
        'extracted_name',
        'qty_received',
        'unit_price_invoiced',
        'discrepancy_type',
    ];

    protected $casts = [
        'qty_received' => 'integer',
        'unit_price_invoiced' => 'decimal:2',
    ];

    public function receipt(): BelongsTo
    {
        return $this->belongsTo(GoodsReceipt::class, 'receipt_id');
    }

    public function poItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrderItem::class, 'po_item_id');
    }

    public function shortageResolutions(): HasMany
    {
        return $this->hasMany(ShortageResolution::class, 'receipt_item_id');
    }
}
