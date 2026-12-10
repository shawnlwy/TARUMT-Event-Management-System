<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/**
 * Minimal Sanctum SPA session login/logout.
 *
 * NOT Module 1 (Account Management) — that module (registration, profile
 * management, password recovery, role administration, etc.) belongs to a
 * teammate and is out of scope here. This exists only so Module 4's
 * registration/attendance/report endpoints can be authenticated against
 * while testing; it should be replaced or merged with the real Account
 * Management module once that is implemented.
 */
class AuthController extends Controller
{
    public function login(Request $request)
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::attempt($credentials)) {
            throw ValidationException::withMessages([
                'email' => ['These credentials do not match our records.'],
            ]);
        }

        if (Auth::user()->status !== 'active') {
            $status = Auth::user()->status;
            Auth::logout();

            throw ValidationException::withMessages([
                'email' => ["This account is {$status}. Contact an administrator for access."],
            ]);
        }

        $request->session()->regenerate();

        return Auth::user()->load('role');
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    public function me(Request $request)
    {
        return $request->user()?->load('role');
    }
}
