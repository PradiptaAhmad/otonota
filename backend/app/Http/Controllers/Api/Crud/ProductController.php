<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\Product;
use Illuminate\Validation\Rule;

class ProductController extends BaseCrudController
{
    protected string $modelClass = Product::class;

    protected array $filterableColumns = ['store_id', 'barcode', 'unit', 'is_active'];

    protected array $searchableColumns = ['name', 'barcode'];

    protected array $allowedRelations = ['store', 'batches', 'supplierQuotes', 'marginAlerts'];

    protected function storeRules(): array
    {
        return [
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'barcode' => [
                'required',
                'string',
                'max:64',
                Rule::unique('products', 'barcode')->where('store_id', request('store_id')),
            ],
            'name' => ['required', 'string', 'max:150'],
            'unit' => ['sometimes', 'string', 'max:32'],
            'selling_price' => ['required', 'numeric', 'min:0'],
            'current_hpp' => ['sometimes', 'numeric', 'min:0'],
            'min_margin_pct' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'reorder_point' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'store_id' => ['sometimes', 'integer', 'exists:stores,id'],
            'barcode' => [
                'sometimes',
                'required',
                'string',
                'max:64',
                Rule::unique('products', 'barcode')->where('store_id', request('store_id'))->ignore($id),
            ],
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'unit' => ['sometimes', 'string', 'max:32'],
            'selling_price' => ['sometimes', 'numeric', 'min:0'],
            'current_hpp' => ['sometimes', 'numeric', 'min:0'],
            'min_margin_pct' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'reorder_point' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
