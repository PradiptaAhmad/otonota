<?php

namespace App\Http\Middleware;

use App\Models\Pengguna;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ApiTokenMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();
        if ($token) {
            $user = Pengguna::where('api_token', $token)->where('aktif', true)->first();
            if ($user) {
                $request->attributes->set('auth_user', $user);
                return $next($request);
            }
        }

        // Demo-friendly fallback if X-Demo-User-Id header is sent (optional for quick POS/admin testing)
        if ($request->header('X-Demo-User-Id')) {
            $user = Pengguna::find($request->header('X-Demo-User-Id'));
            if ($user) {
                $request->attributes->set('auth_user', $user);
                return $next($request);
            }
        }

        return response()->json(['message' => 'Unauthorized. Sertakan Bearer token yang valid.'], 401);
    }
}
