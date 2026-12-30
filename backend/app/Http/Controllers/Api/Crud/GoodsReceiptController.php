<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\GoodsReceipt;
use Illuminate\Validation\Rule;

class GoodsReceiptController extends BaseCrudController
{
    protected string $modelClass = GoodsReceipt::class;

    protected array $enumFilters = [
        'reconciliation_status' => ['DRAFT', 'PENDING_REVIEW', 'CONFIRMED', 'DISCREPANCY'],
    ];

    protected array $filterableColumns = ['po_id', 'received_by'];

    protected array $allowedRelations = ['purchaseOrder', 'receiver', 'items'];

    protected function storeRules(): array
    {
        return [
            'po_id' => ['required', 'integer', 'exists:purchase_orders,id'],
            'received_by' => ['required', 'integer', 'exists:users,id'],
            'receipt_image_url' => ['nullable', 'string', 'max:255'],
            'reconciliation_status' => ['sometimes', Rule::in(['DRAFT', 'PENDING_REVIEW', 'CONFIRMED', 'DISCREPANCY'])],
            'received_at' => ['nullable', 'date'],
            'extraction_metadata' => ['nullable', 'array'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'po_id' => ['sometimes', 'integer', 'exists:purchase_orders,id'],
            'received_by' => ['sometimes', 'integer', 'exists:users,id'],
            'receipt_image_url' => ['nullable', 'string', 'max:255'],
            'reconciliation_status' => ['sometimes', Rule::in(['DRAFT', 'PENDING_REVIEW', 'CONFIRMED', 'DISCREPANCY'])],
            'received_at' => ['nullable', 'date'],
            'extraction_metadata' => ['nullable', 'array'],
        ];
    }
}
