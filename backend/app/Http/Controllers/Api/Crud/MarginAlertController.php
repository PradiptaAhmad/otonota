<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\MarginAlert;
use Illuminate\Validation\Rule;

class MarginAlertController extends BaseCrudController
{
    protected string $modelClass = MarginAlert::class;

    protected array $enumFilters = [
        'status' => ['OPEN', 'APPROVED', 'DISMISSED'],
    ];

    protected array $filterableColumns = ['product_id', 'decided_by'];

    protected array $allowedRelations = ['product', 'decider'];

    protected function storeRules(): array
    {
        return [
            'product_id' => ['required', 'integer', 'exists:products,id'],
            'old_hpp' => ['required', 'numeric', 'min:0'],
            'new_hpp' => ['required', 'numeric', 'min:0'],
            'current_selling_price' => ['required', 'numeric', 'min:0'],
            'current_margin_pct' => ['required', 'numeric'],
            'suggested_selling_price' => ['required', 'numeric', 'min:0'],
            'status' => ['sometimes', Rule::in(['OPEN', 'APPROVED', 'DISMISSED'])],
            'decided_by' => ['nullable', 'integer', 'exists:users,id'],
            'decided_at' => ['nullable', 'date'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'product_id' => ['sometimes', 'integer', 'exists:products,id'],
            'old_hpp' => ['sometimes', 'numeric', 'min:0'],
            'new_hpp' => ['sometimes', 'numeric', 'min:0'],
            'current_selling_price' => ['sometimes', 'numeric', 'min:0'],
            'current_margin_pct' => ['sometimes', 'numeric'],
            'suggested_selling_price' => ['sometimes', 'numeric', 'min:0'],
            'status' => ['sometimes', Rule::in(['OPEN', 'APPROVED', 'DISMISSED'])],
            'decided_by' => ['nullable', 'integer', 'exists:users,id'],
            'decided_at' => ['nullable', 'date'],
        ];
    }
}
