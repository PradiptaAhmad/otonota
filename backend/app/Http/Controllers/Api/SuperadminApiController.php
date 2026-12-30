<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AiAgentLog;
use App\Models\Role;
use App\Models\Store;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SuperadminApiController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $login = trim($credentials['username']);
        $user = User::where('role', 'SUPERADMIN')
            ->where(function ($q) use ($login) {
                $q->where('name', $login)->orWhere('email', $login);
            })
            ->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            return response()->json([
                'message' => 'Username atau password superadmin tidak valid.',
            ], 401);
        }

        $token = Str::random(64);
        Cache::put("superadmin_api_token:{$token}", $user->id, now()->addHours(12));

        return response()->json([
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $token = (string) $request->attributes->get('superadmin_token', '');
        if ($token !== '') {
            Cache::forget("superadmin_api_token:{$token}");
        }

        return response()->json(['message' => 'Logout superadmin berhasil.']);
    }

    public function dashboard(Request $request): JsonResponse
    {
        $stores = Store::with(['users' => function ($q) {
            $q->where('role', 'OWNER')->select('id', 'store_id', 'name', 'email', 'role', 'is_active');
        }])
            ->withCount(['users', 'products', 'aiAgentLogs'])
            ->orderBy('id')
            ->get()
            ->map(function (Store $store) {
                return [
                    'id' => $store->id,
                    'name' => $store->name,
                    'address' => $store->address,
                    'ai_limit_remaining' => $store->ai_limit_remaining,
                    'users_count' => $store->users_count,
                    'products_count' => $store->products_count,
                    'ai_agent_logs_count' => $store->ai_agent_logs_count,
                    'features' => $store->resolvedFeatures(),
                    'admins' => $store->users,
                ];
            });

        $logsQuery = AiAgentLog::with(['store', 'triggeredBy'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($request->filled('store_id')) {
            $logsQuery->where('store_id', $request->integer('store_id'));
        }
        if ($request->filled('workflow_type')) {
            $logsQuery->where('workflow_type', $request->string('workflow_type')->toString());
        }
        if ($request->filled('status')) {
            $logsQuery->where('status', $request->string('status')->toString());
        }

        return response()->json([
            'superadmin' => $request->attributes->get('superadmin_user'),
            'feature_catalog' => Store::FEATURE_CATALOG,
            'stores' => $stores,
            'logs' => $logsQuery->limit(100)->get(),
            'roles' => Role::with('store')->orderBy('id')->get(),
        ]);
    }

    public function createStore(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'address' => ['nullable', 'string'],
            'ai_limit_remaining' => ['nullable', 'integer', 'min:0'],
            'admin_name' => ['nullable', 'string', 'max:120'],
            'admin_email' => ['nullable', 'email', 'max:150', 'unique:users,email'],
            'admin_password' => ['nullable', 'string', 'min:6'],
        ]);

        $store = Store::create([
            'name' => $data['name'],
            'address' => $data['address'] ?? null,
            'ai_limit_remaining' => $data['ai_limit_remaining'] ?? 1000000,
            'enabled_features' => array_fill_keys(array_keys(Store::FEATURE_CATALOG), true),
        ]);

        // Seed default kasir & gudang roles for this store
        Role::create([
            'store_id' => $store->id,
            'name' => 'Kasir',
            'slug' => 'kasir',
            'description' => 'Akses kasir POS',
            'permissions' => ['grants' => 'pos'],
            'is_system' => true,
        ]);
        Role::create([
            'store_id' => $store->id,
            'name' => 'Gudang',
            'slug' => 'gudang',
            'description' => 'Akses penerimaan barang & kelola produk',
            'permissions' => ['grants' => 'penerimaan,kelola-produk,pos'],
            'is_system' => true,
        ]);

        $admin = null;
        if (! empty($data['admin_email']) && ! empty($data['admin_password'])) {
            $admin = User::create([
                'store_id' => $store->id,
                'name' => $data['admin_name'] ?: "Admin {$store->name}",
                'email' => $data['admin_email'],
                'password' => Hash::make($data['admin_password']),
                'role' => 'OWNER',
                'is_active' => true,
            ]);
        }

        return response()->json(['data' => $store, 'admin' => $admin], 201);
    }

    public function assignStoreAdmin(Request $request, Store $store): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
        ]);

        $admin = User::create([
            'store_id' => $store->id,
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'role' => 'OWNER',
            'is_active' => true,
        ]);

        return response()->json([
            'message' => "Akun Admin Client ({$admin->email}) berhasil dibuat untuk {$store->name}.",
            'data' => $admin,
        ], 201);
    }

    public function updateStoreAdmin(Request $request, Store $store, User $user): JsonResponse
    {
        if ($user->store_id !== $store->id || $user->role !== 'OWNER') {
            return response()->json(['message' => 'Akun admin tidak ditemukan pada store ini.'], 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:150', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', 'min:6'],
        ]);

        $payload = [
            'name' => $data['name'] ?? $user->name,
            'email' => $data['email'],
        ];
        if (! empty($data['password'])) {
            $payload['password'] = Hash::make($data['password']);
        }

        $user->update($payload);

        return response()->json([
            'message' => "Akun Admin ({$user->email}) berhasil diperbarui.",
            'data' => $user->fresh(),
        ]);
    }

    public function updateStoreFeatures(Request $request, Store $store): JsonResponse
    {
        $submitted = $request->input('features', []);
        $resolved = [];
        foreach (array_keys(Store::FEATURE_CATALOG) as $key) {
            $resolved[$key] = (bool) ($submitted[$key] ?? false);
        }

        $store->update(['enabled_features' => $resolved]);

        return response()->json([
            'message' => "Fitur untuk \"{$store->name}\" berhasil diperbarui.",
            'features' => $store->resolvedFeatures(),
        ]);
    }

    public function updateAiLimit(Request $request, Store $store): JsonResponse
    {
        $data = $request->validate([
            'ai_limit_remaining' => ['required', 'integer', 'min:0'],
        ]);

        $store->update(['ai_limit_remaining' => $data['ai_limit_remaining']]);

        return response()->json(['data' => $store->fresh()]);
    }
}
