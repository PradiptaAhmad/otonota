<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pengguna;
use App\Models\UsersRole;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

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

    public function index(): JsonResponse
    {
        return response()->json([
            'pegawai' => Pengguna::with('role')->orderBy('id')->get(),
            'roles' => UsersRole::orderBy('created_at')->get(),
            'available_permissions' => self::AVAILABLE_PERMISSIONS,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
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

    public function toggleActive(Pengguna $pengguna): JsonResponse
    {
        $pengguna->aktif = !$pengguna->aktif;
        $pengguna->save();

        return response()->json([
            'message' => $pengguna->aktif ? 'Akun pegawai diaktifkan.' : 'Akun pegawai dinonaktifkan.',
            'data' => $pengguna->load('role'),
        ]);
    }

    public function storeRole(Request $request): JsonResponse
    {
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

    public function updateRole(Request $request, UsersRole $role): JsonResponse
    {
        $data = $request->validate([
            'nama' => 'nullable|string|max:64|unique:usersrole,nama,' . $role->id . ',id',
            'grants' => 'required|string',
        ]);

        $grantsClean = implode(',', array_values(array_unique(array_filter(array_map('trim', explode(',', $data['grants']))))));
        if (empty($grantsClean)) {
            return response()->json(['message' => 'Grants minimal harus berisi 1 izin halaman.'], 422);
        }

        $role->update([
            'nama' => isset($data['nama']) ? strtolower(trim($data['nama'])) : $role->nama,
            'grants' => $grantsClean,
        ]);

        return response()->json([
            'message' => "Grants role {$role->nama} berhasil diperbarui.",
            'data' => $role->fresh(),
        ]);
    }

    public function deleteRole(UsersRole $role): JsonResponse
    {
        if (in_array(strtolower($role->nama), ['pemilik', 'kasir', 'gudang'], true)) {
            return response()->json(['message' => 'Role bawaan sistem tidak dapat dihapus.'], 422);
        }

        if ($role->pengguna()->count() > 0) {
            return response()->json(['message' => 'Role masih digunakan oleh pegawai aktif.'], 422);
        }

        $role->delete();
        return response()->json(['message' => 'Role berhasil dihapus.']);
    }
}
