<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\Role;
use Illuminate\Validation\Rule;

class RoleController extends BaseCrudController
{
    protected string $modelClass = Role::class;

    protected array $filterableColumns = ['store_id', 'is_system', 'slug'];

    protected array $searchableColumns = ['name', 'slug', 'description'];

    protected array $allowedRelations = ['store'];

    protected function storeRules(): array
    {
        return [
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'name' => ['required', 'string', 'max:60'],
            'slug' => [
                'required',
                'string',
                'max:60',
                Rule::unique('roles', 'slug')->where('store_id', request('store_id')),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'permissions' => ['required', 'array'],
            'is_system' => ['sometimes', 'boolean'],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'name' => ['sometimes', 'required', 'string', 'max:60'],
            'slug' => [
                'sometimes',
                'required',
                'string',
                'max:60',
                Rule::unique('roles', 'slug')->where('store_id', request('store_id'))->ignore($id),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'permissions' => ['sometimes', 'array'],
            'is_system' => ['sometimes', 'boolean'],
        ];
    }
}
