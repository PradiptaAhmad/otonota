<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\Sale;
use Illuminate\Validation\Rule;

class SaleController extends BaseCrudController
{
    protected string $modelClass = Sale::class;

    protected array $filterableColumns = ['store_id', 'cashier_id'];

    protected array $searchableColumns = ['invoice_number'];

    protected array $allowedRelations = ['store', 'cashier', 'items'];

    protected function storeRules(): array
    {
        return [
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'cashier_id' => ['required', 'integer', 'exists:users,id'],
            'invoice_number' => ['required', 'string', 'max:64', 'unique:sales,invoice_number'],
            'total_amount' => ['sometimes', 'numeric', 'min:0'],
            'sold_at' => ['nullable', 'date'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'store_id' => ['sometimes', 'integer', 'exists:stores,id'],
            'cashier_id' => ['sometimes', 'integer', 'exists:users,id'],
            'invoice_number' => ['sometimes', 'required', 'string', 'max:64', Rule::unique('sales', 'invoice_number')->ignore($id)],
            'total_amount' => ['sometimes', 'numeric', 'min:0'],
            'sold_at' => ['nullable', 'date'],
        ];
    }
}
