<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\ProductBatch;
use Illuminate\Validation\Rule;

class ProductBatchController extends BaseCrudController
{
    protected string $modelClass = ProductBatch::class;

    protected array $enumFilters = [
        'status' => ['ACTIVE', 'DEPLETED', 'EXPIRED'],
    ];

    protected array $filterableColumns = ['product_id', 'po_id', 'goods_receipt_id', 'expired_date'];

    protected array $searchableColumns = ['batch_code'];

    protected array $allowedRelations = ['product', 'purchaseOrder', 'goodsReceipt'];

    protected function storeRules(): array
    {
        return [
            'product_id' => ['required', 'integer', 'exists:products,id'],
            'po_id' => ['nullable', 'integer', 'exists:purchase_orders,id'],
            'goods_receipt_id' => ['nullable', 'integer', 'exists:goods_receipts,id'],
            'batch_code' => ['required', 'string', 'max:64'],
            'qty_initial' => ['required', 'integer', 'min:0'],
            'qty_remaining' => ['required', 'integer', 'min:0'],
            'purchase_price' => ['required', 'numeric', 'min:0'],
            'expired_date' => ['nullable', 'date'],
            'status' => ['sometimes', Rule::in(['ACTIVE', 'DEPLETED', 'EXPIRED'])],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'product_id' => ['sometimes', 'integer', 'exists:products,id'],
            'po_id' => ['nullable', 'integer', 'exists:purchase_orders,id'],
            'goods_receipt_id' => ['nullable', 'integer', 'exists:goods_receipts,id'],
            'batch_code' => ['sometimes', 'string', 'max:64'],
            'qty_initial' => ['sometimes', 'integer', 'min:0'],
            'qty_remaining' => ['sometimes', 'integer', 'min:0'],
            'purchase_price' => ['sometimes', 'numeric', 'min:0'],
            'expired_date' => ['nullable', 'date'],
            'status' => ['sometimes', Rule::in(['ACTIVE', 'DEPLETED', 'EXPIRED'])],
        ];
    }
}
