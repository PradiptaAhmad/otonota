<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pengguna;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        // 1. Cek apakah user sudah terdaftar di database
        $user = Pengguna::with('role')->where('email', $data['email'])->first();
        if (!$user) {
            return response()->json([
                'message' => 'Akun belum terdaftar di sistem. Silakan hubungi Admin/Pemilik untuk mendaftarkan pegawai.',
            ], 404);
        }

        // 2. Cek apakah akun aktif
        if (!$user->aktif) {
            return response()->json([
                'message' => 'Akun pegawai ini sedang dinonaktifkan oleh Pemilik.',
            ], 403);
        }

        // 3. Cek password
        if (!Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Password salah.'], 401);
        }

        if (!$user->api_token) {
            $user->api_token = 'oto_' . $user->peran . '_' . Str::random(32);
            $user->save();
        }

        $kodeRole = strtolower($user->role?->nama ?? $user->peran);
        $redirectPage = match ($kodeRole) {
            'kasir' => 'pos',
            'gudang' => 'penerimaan',
            default => 'dashboard',
        };

        return response()->json([
            'token' => $user->api_token,
            'user' => $user,
            'role' => $kodeRole,
            'redirect_page' => $redirectPage,
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->attributes->get('auth_user');
        $user?->load('role');
        return response()->json(['user' => $user]);
    }

    public function demoUsers(): JsonResponse
    {
        return response()->json([
            'users' => Pengguna::with('role')->where('aktif', true)->get(['id', 'usersrole_id', 'nama', 'email', 'peran', 'no_wa']),
        ]);
    }
}
