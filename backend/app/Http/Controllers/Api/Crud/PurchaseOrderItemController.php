<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\PurchaseOrderItem;

class PurchaseOrderItemController extends BaseCrudController
{
    protected string $modelClass = PurchaseOrderItem::class;

    protected array $filterableColumns = ['po_id', 'product_id'];

    protected array $allowedRelations = ['purchaseOrder', 'product'];

    protected function storeRules(): array
    {
        return [
            'po_id' => ['required', 'integer', 'exists:purchase_orders,id'],
            'product_id' => ['required', 'integer', 'exists:products,id'],
            'qty_ordered' => ['required', 'integer', 'min:1'],
            'unit_price' => ['required', 'numeric', 'min:0'],
            'subtotal' => ['required', 'numeric', 'min:0'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'po_id' => ['sometimes', 'integer', 'exists:purchase_orders,id'],
            'product_id' => ['sometimes', 'integer', 'exists:products,id'],
            'qty_ordered' => ['sometimes', 'integer', 'min:1'],
            'unit_price' => ['sometimes', 'numeric', 'min:0'],
            'subtotal' => ['sometimes', 'numeric', 'min:0'],
        ];
    }
}
