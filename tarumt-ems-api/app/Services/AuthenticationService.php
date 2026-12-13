<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

class AuthenticationService
{
    public function authenticate(
        string $email,
        string $password,
        string $ip
    ): array {
        $email = Str::lower($email);

        $key = 'login:'.$email.'|'.$ip;

        if (RateLimiter::tooManyAttempts($key, 5)) {
            return [
                'status' => 429,
                'message' => 'Too many login attempts. Please try again later.',
                'retry_after' => RateLimiter::availableIn($key),
            ];
        }

        $user = User::where('email', $email)->first();

        if (! $user) {
            Hash::make($password);
        }

        if (! $user || ! Hash::check(
            $password,
            $user->password
        )) {
            RateLimiter::hit($key, 60);

            return [
                'status' => 401,
                'message' => 'Invalid email or password.',
                'remaining_attempts' => RateLimiter::remaining($key, 5),
            ];
        }

        RateLimiter::clear($key);

        if ($user->status !== 'active') {
            return [
                'status' => 403,
                'message' => 'Your account is not active.',
            ];
        }

        return [
            'status' => 200,
            'user' => $user->load('role'),
        ];
    }
}
