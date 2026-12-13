<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Models\User;
use App\Models\UserMfaSetting;
use Illuminate\Support\Facades\DB;
use PragmaRX\Google2FA\Google2FA;

/** Internal MFA operations. Call only after server-side challenge authorization. */
class AdminMfaService
{
    public function __construct(private Google2FA $totp)
    {
    }

    public function prepareEnrollment(User $actor): array
    {
        $user = User::findOrFail($actor->id);
        $this->assertCurrentAdmin($actor, $user);
        abort_if($user->mfaSetting()->whereNotNull('confirmed_at')->exists(), 409, 'MFA is already configured.');

        $secret = $this->totp->generateSecretKey(32);

        return [
            'secret' => $secret,
            'uri' => $this->totp->getQRCodeUrl('TARUMT EMS', $user->email, $secret),
        ];
    }

    public function matchingStep(string $secret, string $code,?int $previousStep = null): ?int {
        if (!preg_match('/\A[0-9]{6}\z/', $code)) {
            return null;
        }

        $step = $this->totp->verifyKeyNewer(
            $secret,
            $code,
            $previousStep ?? 0
        );

        return is_int($step)
            && ($previousStep === null || $step > $previousStep)
            ? $step
            : null;
    }

    public function generateRecoveryCodes(): array
    {
        $codes = [];
        while (count($codes) < 8) {
            $code = implode('-', str_split(strtoupper(bin2hex(random_bytes(16))), 8));
            if (!in_array($code, $codes, true)) {
                $codes[] = $code;
            }
        }

        return $codes;
    }

    public function recoveryDigest(string $code): ?string
    {
        $normalized = strtoupper(str_replace('-', '', trim($code)));
        if (!preg_match('/\A[0-9A-F]{32}\z/', $normalized)) {
            return null;
        }

        // The recovery codes have 128 bits of random entropy.
        return hash('sha256', $normalized);
    }

    /** Secret must come from an unexpired, email-verified server-side challenge. */
    public function confirmEnrollment(User $actor, string $secret, string $code): array
    {
        return DB::transaction(function () use ($actor, $secret, $code) {
            $user = $this->lockAdmin($actor);
            $setting = $this->lockSetting($user);
            abort_if($setting?->confirmed_at !== null, 409, 'MFA is already configured.');
            $step = $this->matchingStep($secret, $code);
            abort_if($step === null, 422, 'Invalid authenticator code.');

            $codes = $this->generateRecoveryCodes();
            $setting ??= new UserMfaSetting;
            $setting->user_id = $user->id;
            $setting->totp_secret = $secret;
            $setting->confirmed_at = now();
            $setting->last_used_totp_step = $step;
            $setting->recovery_codes = array_map(fn(string $item) => $this->recoveryDigest($item), $codes);
            $setting->save();
            $user->tokens()->delete();

            return $codes;
        });
    }

    /** Consume a TOTP once. The caller must enforce challenge expiry and rate limits. */
    public function verifyTotp(User $actor, string $code): bool
    {
        return DB::transaction(function () use ($actor, $code) {
            $user = $this->lockAdmin($actor);
            $setting = $this->lockSetting($user);
            if (!$setting || $setting->confirmed_at === null) {
                return false;
            }
            $step = $this->matchingStep($setting->totp_secret, $code, $setting->last_used_totp_step);
            if ($step === null) {
                return false;
            }
            $setting->last_used_totp_step = $step;
            $setting->save();

            return true;
        });
    }

    /** Consume a high-entropy recovery code once under the same row locks. */
    public function consumeRecoveryCode(User $actor, string $code): bool
    {
        $digest = $this->recoveryDigest($code);
        if ($digest === null) {
            return false;
        }

        return DB::transaction(function () use ($actor, $digest) {
            $user = $this->lockAdmin($actor);
            $setting = $this->lockSetting($user);
            if (!$setting || $setting->confirmed_at === null) {
                return false;
            }
            $codes = $setting->recovery_codes ?? [];
            foreach ($codes as $index => $stored) {
                if (is_string($stored) && hash_equals($stored, $digest)) {
                    unset($codes[$index]);
                    $setting->recovery_codes = array_values($codes);
                    $setting->save();

                    return true;
                }
            }

            return false;
        });
    }

    private function lockAdmin(User $actor): User
    {
        $user = User::whereKey($actor->id)->lockForUpdate()->firstOrFail();
        $this->assertCurrentAdmin($actor, $user);

        return $user;
    }

    private function assertCurrentAdmin(User $actor, User $user): void
    {
        abort_unless(
            $user->status === 'active'
            && $user->role?->name === 'admin'
            && $user->role_id === $actor->role_id
            && $user->email === $actor->email
            && hash_equals($user->getAuthPassword(), $actor->getAuthPassword()),
            403,
            'Administrator authorization is no longer valid.'
        );
    }

    private function lockSetting(User $user): ?UserMfaSetting
    {
        return $user->mfaSetting()->lockForUpdate()->first();
    }
}
