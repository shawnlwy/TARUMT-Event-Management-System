<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Models\User;
use App\Support\BrowserSession;

class TokenService
{
    public const ADMIN_MFA_ABILITY = 'admin-mfa-verified';
    public const LOCAL_ADMIN_ABILITY = 'local-admin-without-mfa';

    public static function skipAdminMfaForLocalBrowser(bool $browser): bool
    {
        return $browser && app()->environment('local') && config('ems_browser.skip_admin_mfa') === true;
    }
    public function generate(User $user, bool $browser = false, bool $remember = false): string
    {
        if ($user->hasRole('admin')) {
            abort_unless(self::skipAdminMfaForLocalBrowser($browser), 403, 'Administrator MFA is required.');
            return $this->issue($user, $browser, false, ['*', self::LOCAL_ADMIN_ABILITY]);
        }
        return $this->issue($user, $browser, $remember, ['*']);
    }

    /** Internal: call only inside the verified MFA completion transaction. */
    public function generateMfaVerifiedAdmin(User $user, bool $browser, bool $remember): string
    {
        abort_unless($user->hasRole('admin') && $user->status === 'active'
            && $user->mfaSetting()->whereNotNull('confirmed_at')->exists(), 403, 'Administrator MFA is required.');
        return $this->issue($user, $browser, $remember, ['*', self::ADMIN_MFA_ABILITY]);
    }

    private function issue(User $user, bool $browser, bool $remember, array $abilities): string
    {
        return $user->createToken(
            $browser ? BrowserSession::NAME : 'auth-token',
            $abilities,
            ($browser && $remember) ? now()->addDays(BrowserSession::REMEMBER_DAYS) : now()->addHours(8)
        )->plainTextToken;
    }

    public function revoke(User $user): void
    {
        $user->currentAccessToken()->delete();
    }
}
