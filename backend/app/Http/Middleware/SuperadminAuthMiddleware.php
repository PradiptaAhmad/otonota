<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SuperadminAuthMiddleware
{
    /**
     * Memastikan hanya sesi yang login langsung melalui halaman /superadmin/login
     * dengan role SUPERADMIN yang dapat mengakses /superadmin.
     * Pegawai/admin yang login dari halaman login biasa tidak pernah memiliki
     * session flag `superadmin_portal_authenticated`, sehingga tidak bisa masuk
     * meskipun password-nya sama.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $isPortalAuthed = $request->session()->get('superadmin_portal_authenticated') === true;
        $userId = $request->session()->get('superadmin_user_id');

        if (! $isPortalAuthed || ! $userId) {
            return redirect()->route('superadmin.login')
                ->withErrors(['auth' => 'Silakan login melalui portal Superadmin untuk melanjutkan.']);
        }

        $user = User::find($userId);
        if (! $user || $user->role !== 'SUPERADMIN') {
            $request->session()->forget(['superadmin_portal_authenticated', 'superadmin_user_id']);

            return redirect()->route('superadmin.login')
                ->withErrors(['auth' => 'Akses ditolak. Akun Anda tidak memiliki role SUPERADMIN.']);
        }

        $request->attributes->set('superadmin_user', $user);

        return $next($request);
    }
}
