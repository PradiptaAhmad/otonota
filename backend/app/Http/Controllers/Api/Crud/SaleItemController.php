<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\SaleItem;

class SaleItemController extends BaseCrudController
{
    protected string $modelClass = SaleItem::class;

    protected array $filterableColumns = ['sale_id', 'product_id', 'batch_id'];

    protected array $allowedRelations = ['sale', 'product', 'batch'];

    protected function storeRules(): array
    {
        return [
            'sale_id' => ['required', 'integer', 'exists:sales,id'],
            'product_id' => ['required', 'integer', 'exists:products,id'],
            'batch_id' => ['nullable', 'integer', 'exists:product_batches,id'],
            'qty' => ['required', 'integer', 'min:1'],
            'unit_price' => ['required', 'numeric', 'min:0'],
            'hpp_snapshot' => ['required', 'numeric', 'min:0'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'sale_id' => ['sometimes', 'integer', 'exists:sales,id'],
            'product_id' => ['sometimes', 'integer', 'exists:products,id'],
            'batch_id' => ['nullable', 'integer', 'exists:product_batches,id'],
            'qty' => ['sometimes', 'integer', 'min:1'],
            'unit_price' => ['sometimes', 'numeric', 'min:0'],
            'hpp_snapshot' => ['sometimes', 'numeric', 'min:0'],
        ];
    }
}
