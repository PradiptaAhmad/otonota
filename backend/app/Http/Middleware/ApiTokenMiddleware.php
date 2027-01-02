<?php

namespace App\Http\Middleware;

use App\Models\Pengguna;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class ApiTokenMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = null;
        $accessToken = null;

        if ($bearer = $request->bearerToken()) {
            $accessToken = PersonalAccessToken::findToken($bearer);
            if (! $accessToken) {
                return response()->json(['message' => 'Unauthorized. Token Sanctum tidak valid.'], 401);
            }
            $user = $accessToken->tokenable;
            if ($user && method_exists($user, 'withAccessToken')) {
                $user->withAccessToken($accessToken);
            }
        } else {
            $user = Auth::guard('sanctum')->user();
        }

        if ($user instanceof User) {
            if (! $user->is_active || ! in_array($user->role, ['OWNER', 'STAFF'], true)) {
                return response()->json(['message' => 'Akun tidak aktif atau tidak berhak mengakses toko.'], 403);
            }
            if ($accessToken && ! $accessToken->can('store')) {
                return response()->json(['message' => 'Token tidak memiliki izin akses toko.'], 403);
            }
            $user->loadMissing(['store', 'customRole']);
            $request->attributes->set('auth_user', $user);

            return $next($request);
        }

        if ($user instanceof Pengguna) {
            if (! $user->aktif) {
                return response()->json(['message' => 'Akun pegawai ini sedang dinonaktifkan oleh Pemilik.'], 403);
            }
            if ($accessToken && ! $accessToken->can('store')) {
                return response()->json(['message' => 'Token tidak memiliki izin akses toko.'], 403);
            }
            $request->attributes->set('auth_user', $user);

            return $next($request);
        }

        return response()->json(['message' => 'Unauthorized. Sertakan Bearer token Sanctum atau session yang valid.'], 401);
    }
}
