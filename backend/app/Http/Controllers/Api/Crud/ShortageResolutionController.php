<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\ShortageResolution;
use Illuminate\Validation\Rule;

class ShortageResolutionController extends BaseCrudController
{
    protected string $modelClass = ShortageResolution::class;

    protected array $enumFilters = [
        'resolution_type' => ['PARTIAL_CLOSE', 'BACKORDER', 'ALT_SUPPLIER'],
        'status' => ['OPEN', 'RESOLVED'],
    ];

    protected array $filterableColumns = ['receipt_item_id', 'follow_up_po_id', 'resolved_by'];

    protected array $allowedRelations = ['receiptItem', 'followUpPo', 'resolver'];

    protected function storeRules(): array
    {
        return [
            'receipt_item_id' => ['required', 'integer', 'exists:goods_receipt_items,id'],
            'resolution_type' => ['nullable', Rule::in(['PARTIAL_CLOSE', 'BACKORDER', 'ALT_SUPPLIER'])],
            'shortage_qty' => ['required', 'integer', 'min:1'],
            'follow_up_po_id' => ['nullable', 'integer', 'exists:purchase_orders,id'],
            'resolved_by' => ['nullable', 'integer', 'exists:users,id'],
            'resolved_at' => ['nullable', 'date'],
            'status' => ['sometimes', Rule::in(['OPEN', 'RESOLVED'])],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'receipt_item_id' => ['sometimes', 'integer', 'exists:goods_receipt_items,id'],
            'resolution_type' => ['nullable', Rule::in(['PARTIAL_CLOSE', 'BACKORDER', 'ALT_SUPPLIER'])],
            'shortage_qty' => ['sometimes', 'integer', 'min:1'],
            'follow_up_po_id' => ['nullable', 'integer', 'exists:purchase_orders,id'],
            'resolved_by' => ['nullable', 'integer', 'exists:users,id'],
            'resolved_at' => ['nullable', 'date'],
            'status' => ['sometimes', Rule::in(['OPEN', 'RESOLVED'])],
        ];
    }
}
