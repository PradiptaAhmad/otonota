<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pengguna;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        // 1. Cek akun multi-client (tabel users: OWNER = Admin Client, STAFF = Pegawai)
        $clientUser = User::with(['store', 'customRole'])
            ->where('email', $data['email'])
            ->whereIn('role', ['OWNER', 'STAFF'])
            ->first();

        if ($clientUser) {
            if (! $clientUser->is_active) {
                return response()->json([
                    'message' => 'Akun ini sedang dinonaktifkan.',
                ], 403);
            }

            if (! Hash::check($data['password'], $clientUser->password)) {
                return response()->json(['message' => 'Password salah.'], 401);
            }

            if ($request->hasSession()) {
                Auth::guard('web')->login($clientUser);
                $request->session()->regenerate();
            }

            $token = $clientUser->createPlainTextToken('store-session', ['store']);

            $formatted = $this->formatClientUser($clientUser);
            $kodeRole = strtolower($formatted['role']['nama']);
            $redirectPage = match ($kodeRole) {
                'pemilik', 'owner' => 'dashboard',
                'gudang' => 'penerimaan',
                default => 'pos',
            };

            return response()->json([
                'token' => $token,
                'user' => $formatted,
                'role' => $kodeRole,
                'redirect_page' => $redirectPage,
                'store_features' => $clientUser->store?->resolvedFeatures(),
            ]);
        }

        // 2. Fallback: cek tabel pengguna (akun demo/legacy)
        $user = Pengguna::with('role')->where('email', $data['email'])->first();
        if (! $user) {
            return response()->json([
                'message' => 'Akun belum terdaftar di sistem. Silakan hubungi Admin/Pemilik untuk mendaftarkan pegawai.',
            ], 404);
        }

        if (! $user->aktif) {
            return response()->json([
                'message' => 'Akun pegawai ini sedang dinonaktifkan oleh Pemilik.',
            ], 403);
        }

        if (! Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Password salah.'], 401);
        }

        $token = $user->createPlainTextToken('store-session', ['store']);

        $kodeRole = strtolower($user->role?->nama ?? $user->peran);
        $redirectPage = match ($kodeRole) {
            'kasir' => 'pos',
            'gudang' => 'penerimaan',
            default => 'dashboard',
        };

        return response()->json([
            'token' => $token,
            'user' => $user,
            'role' => $kodeRole,
            'redirect_page' => $redirectPage,
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->attributes->get('auth_user') ?? $request->user();
        if ($user && method_exists($user, 'currentAccessToken')) {
            $user->currentAccessToken()?->delete();
        }
        if ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json(['message' => 'Logout berhasil.']);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->attributes->get('auth_user') ?? $request->user();
        if ($user instanceof User) {
            $user->loadMissing(['store', 'customRole']);

            return response()->json([
                'user' => $this->formatClientUser($user),
                'store_features' => $user->store?->resolvedFeatures(),
            ]);
        }

        $user?->load('role');

        return response()->json(['user' => $user]);
    }

    public function demoUsers(): JsonResponse
    {
        return response()->json([
            'users' => Pengguna::with('role')->where('aktif', true)->get(['id', 'usersrole_id', 'nama', 'email', 'peran', 'no_wa']),
        ]);
    }

    private function formatClientUser(User $user): array
    {
        $isOwner = $user->role === 'OWNER';
        $roleSlug = $isOwner ? 'pemilik' : strtolower($user->customRole?->slug ?? 'kasir');
        $grants = $isOwner
            ? ['pos', 'dashboard', 'restock', 'penerimaan', 'kelola-produk', 'margin', 'pegawai']
            : self::extractPermissionKeys($user->customRole?->permissions);

        if (empty($grants)) {
            $grants = match ($roleSlug) {
                'gudang' => ['penerimaan', 'kelola-produk', 'pos'],
                default => ['pos'],
            };
        }

        return [
            'id' => $user->id,
            'store_id' => $user->store_id,
            'role_id' => $user->role_id,
            'nama' => $user->name,
            'email' => $user->email,
            'peran' => $roleSlug,
            'account_type' => 'client_user',
            'store' => $user->store,
            'role' => [
                'id' => $user->customRole?->id,
                'nama' => $user->customRole?->name ?? ($isOwner ? 'pemilik' : $roleSlug),
                'slug' => $roleSlug,
                'grants' => implode(',', $grants),
            ],
        ];
    }

    /**
     * @return list<string>
     */
    public static function extractPermissionKeys(mixed $permissions): array
    {
        if (! is_array($permissions)) {
            return [];
        }

        if (array_is_list($permissions)) {
            return array_values(array_filter(array_map('strval', $permissions)));
        }

        if (isset($permissions['grants']) && is_string($permissions['grants'])) {
            return array_values(array_filter(array_map('trim', explode(',', $permissions['grants']))));
        }

        return array_values(array_filter(array_keys($permissions), fn ($k) => ! empty($permissions[$k])));
    }
}
