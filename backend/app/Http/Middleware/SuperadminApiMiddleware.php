<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class SuperadminApiMiddleware
{
    /**
     * Isolasi API Superadmin menggunakan Laravel Sanctum:
     * hanya menerima Sanctum token ber-ability `superadmin` yang diterbitkan
     * dari endpoint POST /api/superadmin/login untuk user ber-role SUPERADMIN.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = null;
        $accessToken = null;

        if ($bearer = $request->bearerToken()) {
            $accessToken = PersonalAccessToken::findToken($bearer);
            if (! $accessToken) {
                return response()->json(['message' => 'Unauthorized. Token Superadmin tidak valid.'], 401);
            }
            $user = $accessToken->tokenable;
            if ($user && method_exists($user, 'withAccessToken')) {
                $user->withAccessToken($accessToken);
            }
        } else {
            $user = Auth::guard('sanctum')->user();
        }

        if (! $user) {
            return response()->json(['message' => 'Unauthorized. Login melalui halaman Superadmin diperlukan.'], 401);
        }

        if (! ($user instanceof User) || $user->role !== 'SUPERADMIN' || ($accessToken && ! $accessToken->can('superadmin'))) {
            return response()->json(['message' => 'Forbidden. Hanya SUPERADMIN yang diizinkan.'], 403);
        }

        $request->attributes->set('superadmin_user', $user);

        return $next($request);
    }
}
