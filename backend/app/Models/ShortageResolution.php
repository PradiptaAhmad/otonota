<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ShortageResolution extends Model
{
    protected $fillable = [
        'receipt_item_id',
        'resolution_type',
        'shortage_qty',
        'follow_up_po_id',
        'resolved_by',
        'resolved_at',
        'status',
    ];

    protected $casts = [
        'shortage_qty' => 'integer',
        'resolved_at' => 'datetime',
    ];

    public function receiptItem(): BelongsTo
    {
        return $this->belongsTo(GoodsReceiptItem::class, 'receipt_item_id');
    }

    public function followUpPo(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'follow_up_po_id');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}
