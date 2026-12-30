<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\Store;
use Illuminate\Http\JsonResponse;

class StoreController extends BaseCrudController
{
    protected string $modelClass = Store::class;

    protected array $searchableColumns = ['name', 'address'];

    protected array $allowedRelations = ['users', 'roles', 'products', 'suppliers', 'aiAgentLogs'];

    public function features(Store $store): JsonResponse
    {
        return response()->json([
            'store_id' => $store->id,
            'store_name' => $store->name,
            'ai_limit_remaining' => $store->ai_limit_remaining,
            'features' => $store->resolvedFeatures(),
        ]);
    }

    protected function storeRules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'address' => ['nullable', 'string'],
            'default_min_margin_pct' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'default_restock_budget' => ['sometimes', 'numeric', 'min:0'],
            'ai_limit_remaining' => ['sometimes', 'integer', 'min:0'],
            'enabled_features' => ['nullable', 'array'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'address' => ['nullable', 'string'],
            'default_min_margin_pct' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'default_restock_budget' => ['sometimes', 'numeric', 'min:0'],
            'ai_limit_remaining' => ['sometimes', 'integer', 'min:0'],
            'enabled_features' => ['nullable', 'array'],
        ];
    }
}
