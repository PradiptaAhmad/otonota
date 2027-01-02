<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\PurchaseOrder;
use Illuminate\Validation\Rule;

class PurchaseOrderController extends BaseCrudController
{
    protected string $modelClass = PurchaseOrder::class;

    protected array $enumFilters = [
        'status' => ['PENDING_APPROVAL', 'APPROVED', 'PARTIAL', 'CLOSED', 'REJECTED'],
    ];

    protected array $filterableColumns = ['store_id', 'supplier_id', 'approved_by'];

    protected array $searchableColumns = ['po_number'];

    protected array $allowedRelations = ['store', 'supplier', 'approver', 'items', 'goodsReceipts'];

    protected function storeRules(): array
    {
        return [
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'supplier_id' => ['required', 'integer', 'exists:suppliers,id'],
            'po_number' => ['required', 'string', 'max:64', 'unique:purchase_orders,po_number'],
            'status' => ['sometimes', Rule::in(['PENDING_APPROVAL', 'APPROVED', 'PARTIAL', 'CLOSED', 'REJECTED'])],
            'budget_cap' => ['nullable', 'numeric', 'min:0'],
            'shipping_cost' => ['sometimes', 'numeric', 'min:0'],
            'total_amount' => ['sometimes', 'numeric', 'min:0'],
            'approved_by' => ['nullable', 'integer', 'exists:users,id'],
            'approved_at' => ['nullable', 'date'],
            'agent_metadata' => ['nullable', 'array'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'store_id' => ['sometimes', 'integer', 'exists:stores,id'],
            'supplier_id' => ['sometimes', 'integer', 'exists:suppliers,id'],
            'po_number' => ['sometimes', 'required', 'string', 'max:64', Rule::unique('purchase_orders', 'po_number')->ignore($id)],
            'status' => ['sometimes', Rule::in(['PENDING_APPROVAL', 'APPROVED', 'PARTIAL', 'CLOSED', 'REJECTED'])],
            'budget_cap' => ['nullable', 'numeric', 'min:0'],
            'shipping_cost' => ['sometimes', 'numeric', 'min:0'],
            'total_amount' => ['sometimes', 'numeric', 'min:0'],
            'approved_by' => ['nullable', 'integer', 'exists:users,id'],
            'approved_at' => ['nullable', 'date'],
            'agent_metadata' => ['nullable', 'array'],
        ];
    }
}
