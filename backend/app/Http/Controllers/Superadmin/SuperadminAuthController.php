<?php

namespace App\Http\Controllers\Superadmin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\View\View;

class SuperadminAuthController extends Controller
{
    public function showLogin(Request $request): View|RedirectResponse
    {
        if (
            $request->session()->get('superadmin_portal_authenticated') === true
            && $request->session()->has('superadmin_user_id')
        ) {
            $user = User::find($request->session()->get('superadmin_user_id'));
            if ($user && $user->role === 'SUPERADMIN') {
                return redirect()->route('superadmin.dashboard');
            }
        }

        return view('superadmin.login');
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $login = trim($credentials['username']);
        $user = User::where('role', 'SUPERADMIN')
            ->where(function ($q) use ($login) {
                $q->where('name', $login)->orWhere('email', $login);
            })
            ->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            return back()
                ->withInput($request->only('username'))
                ->withErrors(['username' => 'Username atau password superadmin tidak valid.']);
        }

        $request->session()->regenerate();
        $request->session()->put('superadmin_portal_authenticated', true);
        $request->session()->put('superadmin_user_id', $user->id);

        return redirect()->route('superadmin.dashboard');
    }

    public function logout(Request $request): RedirectResponse
    {
        $request->session()->forget(['superadmin_portal_authenticated', 'superadmin_user_id']);
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('superadmin.login');
    }
}
