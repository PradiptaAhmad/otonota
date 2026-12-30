<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pengguna;
use App\Models\Role;
use App\Models\Store;
use App\Models\User;
use App\Models\UsersRole;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PegawaiController extends Controller
{
    public const AVAILABLE_PERMISSIONS = [
        ['key' => 'pos', 'label' => 'Kasir POS'],
        ['key' => 'dashboard', 'label' => 'Admin Pemilik'],
        ['key' => 'restock', 'label' => 'Agen AI Restock'],
        ['key' => 'penerimaan', 'label' => 'Gudang & Nota'],
        ['key' => 'kelola-produk', 'label' => 'Kelola Produk'],
        ['key' => 'margin', 'label' => 'Margin & Integrasi'],
        ['key' => 'pegawai', 'label' => 'Pegawai & Role'],
    ];

    public function index(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        if ($authUser instanceof User) {
            $storeId = $authUser->store_id;

            $pegawai = User::with('customRole')
                ->where('store_id', $storeId)
                ->whereIn('role', ['OWNER', 'STAFF'])
                ->orderBy('id')
                ->get()
                ->map(fn (User $u) => $this->formatClientEmployee($u));

            $roles = Role::where('store_id', $storeId)
                ->orderBy('id')
                ->get()
                ->map(fn (Role $r) => $this->formatClientRole($r));

            $store = Store::find($storeId);

            return response()->json([
                'pegawai' => $pegawai,
                'roles' => $roles,
                'available_permissions' => self::AVAILABLE_PERMISSIONS,
                'feature_catalog' => Store::FEATURE_CATALOG,
                'superadmin_features' => $store?->superadminFeatures(),
                'admin_disabled_features' => $store?->admin_disabled_features ?? [],
                'store_features' => $store?->resolvedFeatures(),
            ]);
        }

        return response()->json([
            'pegawai' => Pengguna::with('role')->orderBy('id')->get(),
            'roles' => UsersRole::orderBy('created_at')->get(),
            'available_permissions' => self::AVAILABLE_PERMISSIONS,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        if ($authUser instanceof User) {
            $storeId = $authUser->store_id;
            $data = $request->validate([
                'nama' => 'required|string|max:120',
                'email' => 'required|email|unique:users,email',
                'password' => 'required|string|min:6',
                'usersrole_id' => [
                    'required',
                    Rule::exists('roles', 'id')->where('store_id', $storeId),
                ],
            ]);

            $role = Role::where('store_id', $storeId)->findOrFail($data['usersrole_id']);

            $employee = User::create([
                'store_id' => $storeId,
                'role_id' => $role->id,
                'name' => $data['nama'],
                'email' => $data['email'],
                'password' => Hash::make($data['password']),
                'role' => 'STAFF',
                'api_token' => 'oto_u_' . Str::random(40),
                'is_active' => true,
            ]);

            return response()->json([
                'message' => "Pegawai {$employee->name} ({$role->name}) berhasil ditambahkan.",
                'data' => $this->formatClientEmployee($employee->load('customRole')),
            ], 201);
        }

        $data = $request->validate([
            'nama' => 'required|string|max:120',
            'email' => 'required|email|unique:pengguna,email',
            'password' => 'required|string|min:6',
            'no_wa' => 'nullable|string|max:30',
            'usersrole_id' => 'required|uuid|exists:usersrole,id',
        ]);

        $role = UsersRole::findOrFail($data['usersrole_id']);
        $namaLower = strtolower($role->nama);
        $peran = in_array($namaLower, ['pemilik', 'kasir', 'gudang']) ? $namaLower : 'kasir';

        $pegawai = Pengguna::create([
            'usersrole_id' => $role->id,
            'nama' => $data['nama'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'no_wa' => $data['no_wa'] ?? null,
            'peran' => $peran,
            'api_token' => 'oto_' . $peran . '_' . Str::random(32),
            'aktif' => true,
        ]);

        return response()->json([
            'message' => "Pegawai {$pegawai->nama} ({$role->nama}) berhasil ditambahkan.",
            'data' => $pegawai->load('role'),
        ], 201);
    }

    public function toggleActive(Request $request, string $pengguna): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        if ($authUser instanceof User) {
            $employee = User::where('store_id', $authUser->store_id)->findOrFail($pengguna);
            $employee->is_active = ! $employee->is_active;
            $employee->save();

            return response()->json([
                'message' => $employee->is_active ? 'Akun pegawai diaktifkan.' : 'Akun pegawai dinonaktifkan.',
                'data' => $this->formatClientEmployee($employee->load('customRole')),
            ]);
        }

        $model = Pengguna::findOrFail($pengguna);
        $model->aktif = ! $model->aktif;
        $model->save();

        return response()->json([
            'message' => $model->aktif ? 'Akun pegawai diaktifkan.' : 'Akun pegawai dinonaktifkan.',
            'data' => $model->load('role'),
        ]);
    }

    public function storeRole(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        if ($authUser instanceof User) {
            $storeId = $authUser->store_id;
            $data = $request->validate([
                'nama' => 'required|string|max:60',
                'grants' => 'required|string',
            ]);

            $slug = Str::slug($data['nama'], '_');
            if (Role::where('store_id', $storeId)->where('slug', $slug)->exists()) {
                return response()->json(['message' => "Role {$data['nama']} sudah ada di toko ini."], 422);
            }

            $grantsClean = implode(',', array_values(array_unique(array_filter(array_map('trim', explode(',', $data['grants']))))));
            $role = Role::create([
                'store_id' => $storeId,
                'name' => trim($data['nama']),
                'slug' => $slug,
                'permissions' => ['grants' => $grantsClean ?: 'pos'],
                'is_system' => false,
            ]);

            return response()->json([
                'message' => "Role {$role->name} berhasil ditambahkan.",
                'data' => $this->formatClientRole($role),
            ], 201);
        }

        $data = $request->validate([
            'nama' => 'required|string|max:64|unique:usersrole,nama',
            'grants' => 'required|string',
        ]);

        $grantsClean = implode(',', array_values(array_unique(array_filter(array_map('trim', explode(',', $data['grants']))))));

        $role = UsersRole::create([
            'nama' => strtolower(trim($data['nama'])),
            'grants' => $grantsClean ?: 'pos',
        ]);

        return response()->json([
            'message' => "Role {$role->nama} berhasil ditambahkan.",
            'data' => $role,
        ], 201);
    }

    public function updateRole(Request $request, string $role): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        if ($authUser instanceof User) {
            $model = Role::where('store_id', $authUser->store_id)->findOrFail($role);
            $data = $request->validate([
                'nama' => 'nullable|string|max:60',
                'grants' => 'required|string',
            ]);

            $grantsClean = implode(',', array_values(array_unique(array_filter(array_map('trim', explode(',', $data['grants']))))));
            if ($grantsClean === '') {
                return response()->json(['message' => 'Grants minimal harus berisi 1 izin halaman.'], 422);
            }

            $model->update([
                'name' => isset($data['nama']) ? trim($data['nama']) : $model->name,
                'permissions' => ['grants' => $grantsClean],
            ]);

            return response()->json([
                'message' => "Grants role {$model->name} berhasil diperbarui.",
                'data' => $this->formatClientRole($model->fresh()),
            ]);
        }

        $model = UsersRole::findOrFail($role);
        $data = $request->validate([
            'nama' => 'nullable|string|max:64|unique:usersrole,nama,' . $model->id . ',id',
            'grants' => 'required|string',
        ]);

        $grantsClean = implode(',', array_values(array_unique(array_filter(array_map('trim', explode(',', $data['grants']))))));
        if (empty($grantsClean)) {
            return response()->json(['message' => 'Grants minimal harus berisi 1 izin halaman.'], 422);
        }

        $model->update([
            'nama' => isset($data['nama']) ? strtolower(trim($data['nama'])) : $model->nama,
            'grants' => $grantsClean,
        ]);

        return response()->json([
            'message' => "Grants role {$model->nama} berhasil diperbarui.",
            'data' => $model->fresh(),
        ]);
    }

    public function deleteRole(Request $request, string $role): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        if ($authUser instanceof User) {
            $model = Role::where('store_id', $authUser->store_id)->findOrFail($role);
            if ($model->is_system) {
                return response()->json(['message' => 'Role bawaan sistem tidak dapat dihapus.'], 422);
            }
            if (User::where('role_id', $model->id)->exists()) {
                return response()->json(['message' => 'Role masih digunakan oleh pegawai aktif.'], 422);
            }
            $model->delete();

            return response()->json(['message' => 'Role berhasil dihapus.']);
        }

        $model = UsersRole::findOrFail($role);
        if (in_array(strtolower($model->nama), ['pemilik', 'kasir', 'gudang'], true)) {
            return response()->json(['message' => 'Role bawaan sistem tidak dapat dihapus.'], 422);
        }

        if ($model->pengguna()->count() > 0) {
            return response()->json(['message' => 'Role masih digunakan oleh pegawai aktif.'], 422);
        }

        $model->delete();

        return response()->json(['message' => 'Role berhasil dihapus.']);
    }

    public function updateStoreFeatures(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        if (! ($authUser instanceof User) || $authUser->role !== 'OWNER' || ! $authUser->store_id) {
            return response()->json(['message' => 'Hanya Admin/Pemilik toko yang dapat mengatur fitur toko.'], 403);
        }

        $data = $request->validate([
            'disabled_features' => ['present', 'array'],
            'disabled_features.*' => ['string'],
        ]);

        $validKeys = array_keys(Store::FEATURE_CATALOG);
        $disabled = array_values(array_intersect($data['disabled_features'], $validKeys));

        $store = Store::findOrFail($authUser->store_id);
        $store->update(['admin_disabled_features' => $disabled]);

        return response()->json([
            'message' => 'Pengaturan fitur toko berhasil diperbarui dan berlaku untuk seluruh pegawai toko ini.',
            'admin_disabled_features' => $store->admin_disabled_features,
            'store_features' => $store->resolvedFeatures(),
        ]);
    }

    private function formatClientEmployee(User $u): array
    {
        $isOwner = $u->role === 'OWNER';
        $roleSlug = $isOwner ? 'pemilik' : strtolower($u->customRole?->slug ?? 'kasir');
        $grants = $isOwner
            ? implode(',', array_column(self::AVAILABLE_PERMISSIONS, 'key'))
            : implode(',', AuthController::extractPermissionKeys($u->customRole?->permissions));

        return [
            'id' => $u->id,
            'store_id' => $u->store_id,
            'usersrole_id' => $u->role_id,
            'nama' => $u->name,
            'email' => $u->email,
            'peran' => $roleSlug,
            'aktif' => $u->is_active,
            'role' => [
                'id' => $u->customRole?->id,
                'nama' => $u->customRole?->name ?? ($isOwner ? 'pemilik' : $roleSlug),
                'grants' => $grants ?: 'pos',
            ],
        ];
    }

    private function formatClientRole(Role $r): array
    {
        return [
            'id' => $r->id,
            'store_id' => $r->store_id,
            'nama' => $r->name,
            'slug' => $r->slug,
            'grants' => implode(',', AuthController::extractPermissionKeys($r->permissions)),
            'is_system' => $r->is_system,
        ];
    }
}
