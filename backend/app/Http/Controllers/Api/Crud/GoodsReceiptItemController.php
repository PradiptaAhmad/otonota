<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\GoodsReceiptItem;
use Illuminate\Validation\Rule;

class GoodsReceiptItemController extends BaseCrudController
{
    protected string $modelClass = GoodsReceiptItem::class;

    protected array $enumFilters = [
        'discrepancy_type' => ['MATCH', 'SHORTAGE', 'OVERAGE', 'PRICE_MISMATCH'],
    ];

    protected array $filterableColumns = ['receipt_id', 'po_item_id'];

    protected array $searchableColumns = ['extracted_name'];

    protected array $allowedRelations = ['receipt', 'poItem', 'shortageResolutions'];

    protected function storeRules(): array
    {
        return [
            'receipt_id' => ['required', 'integer', 'exists:goods_receipts,id'],
            'po_item_id' => ['nullable', 'integer', 'exists:purchase_order_items,id'],
            'extracted_name' => ['nullable', 'string', 'max:255'],
            'qty_received' => ['required', 'integer', 'min:0'],
            'unit_price_invoiced' => ['required', 'numeric', 'min:0'],
            'discrepancy_type' => ['sometimes', Rule::in(['MATCH', 'SHORTAGE', 'OVERAGE', 'PRICE_MISMATCH'])],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'receipt_id' => ['sometimes', 'integer', 'exists:goods_receipts,id'],
            'po_item_id' => ['nullable', 'integer', 'exists:purchase_order_items,id'],
            'extracted_name' => ['nullable', 'string', 'max:255'],
            'qty_received' => ['sometimes', 'integer', 'min:0'],
            'unit_price_invoiced' => ['sometimes', 'numeric', 'min:0'],
            'discrepancy_type' => ['sometimes', Rule::in(['MATCH', 'SHORTAGE', 'OVERAGE', 'PRICE_MISMATCH'])],
        ];
    }
}
