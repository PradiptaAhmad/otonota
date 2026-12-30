<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RoleMiddleware
{
    public function handle(Request $request, Closure $next, string ...$requirements): Response
    {
        $user = $request->attributes->get('auth_user');
        if (!$user) {
            return response()->json(['message' => 'Unauthorized. Sertakan Bearer token yang valid.'], 401);
        }

        $user->loadMissing('role');
        $userRole = strtolower($user->role?->nama ?? $user->peran);

        // Pemilik selalu memiliki akses penuh
        if ($userRole === 'pemilik') {
            return $next($request);
        }

        $hakAkses = $user->role ? $user->role->getGrantsList() : [];

        foreach ($requirements as $req) {
            if (str_starts_with($req, 'perm:')) {
                $perm = substr($req, 5);
                if (in_array($perm, $hakAkses, true)) {
                    return $next($request);
                }
            } elseif ($userRole === $req) {
                return $next($request);
            }
        }

        return response()->json([
            'message' => 'Akun anda tidak berhak membuka halaman ini silakan kembali ke halaman anda',
            'role' => $userRole,
        ], 403);
    }
}
