<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\Supplier;

class SupplierController extends BaseCrudController
{
    protected string $modelClass = Supplier::class;

    protected array $filterableColumns = ['store_id', 'is_api_enabled', 'is_active'];

    protected array $searchableColumns = ['name', 'api_endpoint'];

    protected array $allowedRelations = ['store', 'quotes', 'purchaseOrders'];

    protected function storeRules(): array
    {
        return [
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'name' => ['required', 'string', 'max:150'],
            'api_endpoint' => ['nullable', 'string', 'max:255'],
            'is_api_enabled' => ['sometimes', 'boolean'],
            'default_shipping_cost' => ['sometimes', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'store_id' => ['sometimes', 'integer', 'exists:stores,id'],
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'api_endpoint' => ['nullable', 'string', 'max:255'],
            'is_api_enabled' => ['sometimes', 'boolean'],
            'default_shipping_cost' => ['sometimes', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
