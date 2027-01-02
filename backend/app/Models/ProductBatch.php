<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductBatch extends Model
{
    protected $fillable = [
        'product_id',
        'po_id',
        'goods_receipt_id',
        'batch_code',
        'qty_initial',
        'qty_remaining',
        'purchase_price',
        'expired_date',
        'status',
    ];

    protected $casts = [
        'qty_initial' => 'integer',
        'qty_remaining' => 'integer',
        'purchase_price' => 'decimal:2',
        'expired_date' => 'date',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'po_id');
    }

    public function goodsReceipt(): BelongsTo
    {
        return $this->belongsTo(GoodsReceipt::class, 'goods_receipt_id');
    }
}
