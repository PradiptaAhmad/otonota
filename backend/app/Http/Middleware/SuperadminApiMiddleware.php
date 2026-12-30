<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class SuperadminApiMiddleware
{
    /**
     * Isolasi API Superadmin: hanya menerima token yang diterbitkan khusus
     * dari endpoint POST /api/superadmin/login untuk user ber-role SUPERADMIN.
     * Token pegawai/admin biasa (api_token di tabel pengguna) ditolak.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken() ?: (string) $request->query('token', '');
        if ($token === '') {
            return response()->json(['message' => 'Unauthorized. Login melalui halaman Superadmin diperlukan.'], 401);
        }

        $userId = Cache::get("superadmin_api_token:{$token}");
        if (! $userId) {
            return response()->json(['message' => 'Sesi Superadmin tidak valid atau kedaluwarsa.'], 401);
        }

        $user = User::find($userId);
        if (! $user || $user->role !== 'SUPERADMIN') {
            return response()->json(['message' => 'Forbidden. Hanya SUPERADMIN yang diizinkan.'], 403);
        }

        $request->attributes->set('superadmin_user', $user);
        $request->attributes->set('superadmin_token', $token);

        return $next($request);
    }
}
