<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\SupplierQuote;
use Illuminate\Validation\Rule;

class SupplierQuoteController extends BaseCrudController
{
    protected string $modelClass = SupplierQuote::class;

    protected array $enumFilters = [
        'source' => ['API', 'LOCAL_CATALOG'],
    ];

    protected array $filterableColumns = ['supplier_id', 'product_id'];

    protected array $allowedRelations = ['supplier', 'product'];

    protected function storeRules(): array
    {
        return [
            'supplier_id' => ['required', 'integer', 'exists:suppliers,id'],
            'product_id' => ['required', 'integer', 'exists:products,id'],
            'unit_price' => ['required', 'numeric', 'min:0'],
            'moq' => ['sometimes', 'integer', 'min:1'],
            'shipping_cost' => ['sometimes', 'numeric', 'min:0'],
            'source' => ['sometimes', Rule::in(['API', 'LOCAL_CATALOG'])],
            'fetched_at' => ['nullable', 'date'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'supplier_id' => ['sometimes', 'integer', 'exists:suppliers,id'],
            'product_id' => ['sometimes', 'integer', 'exists:products,id'],
            'unit_price' => ['sometimes', 'numeric', 'min:0'],
            'moq' => ['sometimes', 'integer', 'min:1'],
            'shipping_cost' => ['sometimes', 'numeric', 'min:0'],
            'source' => ['sometimes', Rule::in(['API', 'LOCAL_CATALOG'])],
            'fetched_at' => ['nullable', 'date'],
        ];
    }
}
