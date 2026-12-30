<?php

namespace App\Http\Controllers\Api\Crud;

use App\Models\User;
use Illuminate\Validation\Rule;

class UserController extends BaseCrudController
{
    protected string $modelClass = User::class;

    protected array $enumFilters = [
        'role' => ['OWNER', 'STAFF', 'SUPERADMIN'],
    ];

    protected array $filterableColumns = ['store_id'];

    protected array $searchableColumns = ['name', 'email'];

    protected array $allowedRelations = ['store'];

    protected function storeRules(): array
    {
        return [
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['sometimes', Rule::in(['OWNER', 'STAFF', 'SUPERADMIN'])],
        ];
    }

    protected function updateRules(int|string $id): array
    {
        return [
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'email' => ['sometimes', 'required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($id)],
            'password' => ['sometimes', 'string', 'min:6'],
            'role' => ['sometimes', Rule::in(['OWNER', 'STAFF', 'SUPERADMIN'])],
        ];
    }
}
