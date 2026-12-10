<?php

namespace App\Services;

use App\Models\User;
use App\Support\BrowserSession;

class TokenService
{
    public function generate(User $user, bool $browser = false, bool $remember = false): string
    {
        return $user->createToken(
            $browser ? BrowserSession::NAME : 'auth-token',
            ['*'],
            ($browser && $remember) ? now()->addDays(BrowserSession::REMEMBER_DAYS) : now()->addHours(8)
        )->plainTextToken;
    }

    public function revoke(User $user): void
    {
        $user->currentAccessToken()->delete();
    }
}
