<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Mail\PasswordChangeOtpMail;
use App\Models\User;
use App\Support\OtpCode;
use Illuminate\Contracts\Cache\LockProvider;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;
use Throwable;

class PasswordChangeOtpService
{
    private const OTP_TTL = 300;

    private const CHALLENGE_TTL = 900;

    private const COOLDOWN = 60;

    private const MAX_ATTEMPTS = 5;

    private const MAX_SENDS = 5;

    private const SEND_WINDOW = 3600;

    public function __construct(private AccountAuditService $audit) {}

    private function cache()
    {
        return Cache::store('database');
    }

    private function key(User $user): string
    {
        return 'password-change:'.$user->id;
    }

    private function digest(string $value): string
    {
        return OtpCode::digest($value);
    }

    private function fingerprint(User $user): string
    {
        return $this->digest('password-change:account:'.$user->id.':'.$user->email.':'.$user->getAuthPassword());
    }

    private function tokenId(User $user): string
    {
        $token = $user->currentAccessToken();
        abort_unless($token instanceof PersonalAccessToken && $token->getKey(), 401, 'Unauthenticated.');

        return (string) $token->getKey();
    }

    private function ensureActiveToken(User $user, string $tokenId): void
    {
        abort_unless($user->status === 'active', 403, 'Your account is not active.');
        $token = $user->tokens()->whereKey($tokenId)->first();
        $expiration = config('sanctum.expiration');
        abort_unless($token
            && (! $token->expires_at || $token->expires_at->isFuture())
            && (! $expiration || $token->created_at->gt(now()->subMinutes((int) $expiration))), 401, 'Unauthenticated.');
    }

    private function locked(User $user, callable $callback)
    {
        $store = $this->cache()->getStore();
        if (! $store instanceof LockProvider) {
            throw new \RuntimeException('Atomic cache locks are required.');
        }

        try {
            return $store->lock($this->key($user).':lock', 60)->block(5, $callback);
        } catch (LockTimeoutException $exception) {
            abort(503, 'Please try again in a few seconds.');
        }
    }

    private function invalid(): never
    {
        abort(422, 'The verification code or request is invalid or expired.');
    }

    private function tooManyRequests(int $seconds): never
    {
        $seconds = max(1, $seconds);
        throw new HttpResponseException(response()->json([
            'message' => 'Please wait before requesting another code.',
            'retry_after' => $seconds,
        ], 429)->header('Retry-After', (string) $seconds));
    }

    private function reserveSend(User $user): void
    {
        $cache = $this->cache();
        $key = $this->key($user).':send-limit';
        $now = now()->timestamp;
        $limit = $cache->get($key);
        if (! $limit || $limit['window_end'] <= $now) {
            $limit = ['count' => 0, 'window_end' => $now + self::SEND_WINDOW, 'next_send' => 0];
        }
        if ($limit['count'] >= self::MAX_SENDS) {
            $this->tooManyRequests($limit['window_end'] - $now);
        }
        if ($limit['next_send'] > $now) {
            $this->tooManyRequests($limit['next_send'] - $now);
        }
        $limit['count']++;
        $limit['next_send'] = $now + self::COOLDOWN;
        $cache->put($key, $limit, $limit['window_end'] - $now);
    }

    private function otpHash(string $id, string $otp): string
    {
        return $this->digest('password-change:otp:'.$id.':'.$otp);
    }

    private function issue(User $user, array $challenge): array
    {
        $now = now()->timestamp;
        if ($challenge['expires_at'] <= $now) {
            $this->invalid();
        }
        $this->reserveSend($user);
        do {
            $otp = OtpCode::generate();
            $hash = $this->otpHash($challenge['id'], $otp);
        } while (isset($challenge['otp_hash']) && hash_equals($challenge['otp_hash'], $hash));

        $challenge['otp_hash'] = $hash;
        $challenge['otp_expires_at'] = min($challenge['expires_at'], $now + self::OTP_TTL);
        $challenge['next_send'] = $now + self::COOLDOWN;
        $challenge['attempts'] = 0;
        $this->cache()->put($this->key($user), $challenge, $challenge['expires_at'] - $now);

        return ['challenge' => $challenge, 'otp' => $otp, 'email' => $user->email, 'name' => $user->full_name];
    }

    private function deliver(User $user, array $delivery): array
    {
        $challenge = $delivery['challenge'];
        try {
            $minutes = max(1, (int) ceil(($challenge['otp_expires_at'] - now()->timestamp) / 60));
            Mail::to($delivery['email'])->send(new PasswordChangeOtpMail($delivery['name'], $delivery['otp'], $minutes));
        } catch (Throwable $exception) {
            Log::warning('Password change verification email could not be sent.');
            $this->locked($user, function () use ($user, $challenge) {
                $current = $this->cache()->get($this->key($user));
                if ($current && hash_equals($current['id'], $challenge['id']) && hash_equals($current['otp_hash'], $challenge['otp_hash'])) {
                    $current['otp_expires_at'] = 0;
                    $this->cache()->put($this->key($user), $current, max(1, $current['expires_at'] - now()->timestamp));
                }
            });
            abort(503, 'Unable to send the verification email.');
        }

        $now = now()->timestamp;

        return [
            'message' => 'Verification code sent to your account email.',
            'challenge_id' => $challenge['id'],
            'expires_in' => max(0, $challenge['otp_expires_at'] - $now),
            'resend_after' => max(0, $challenge['next_send'] - $now),
        ];
    }

    private function challenge(User $user, string $tokenId, string $id): array
    {
        $challenge = $this->cache()->get($this->key($user));
        if (! $challenge || ! hash_equals($challenge['id'], $id)
            || $challenge['token_id'] !== $tokenId
            || $challenge['expires_at'] <= now()->timestamp
            || ! hash_equals($challenge['fingerprint'], $this->fingerprint($user))) {
            $this->invalid();
        }

        return $challenge;
    }

    public function start(User $user, array $data): array
    {
        $tokenId = $this->tokenId($user);
        $delivery = $this->locked($user, function () use ($user, $tokenId, $data) {
            $fresh = User::findOrFail($user->id);
            $this->ensureActiveToken($fresh, $tokenId);
            if (! Hash::check($data['current_password'], $fresh->getAuthPassword())) {
                throw ValidationException::withMessages(['current_password' => ['The current password is incorrect.']]);
            }
            if (Hash::check($data['password'], $fresh->getAuthPassword())) {
                throw ValidationException::withMessages(['password' => ['The new password must be different from the current password.']]);
            }

            return $this->issue($fresh, [
                'id' => bin2hex(random_bytes(32)),
                'token_id' => $tokenId,
                'fingerprint' => $this->fingerprint($fresh),
                'password_hash' => Hash::make($data['password']),
                'expires_at' => now()->timestamp + self::CHALLENGE_TTL,
            ]);
        });

        return $this->deliver($user, $delivery);
    }

    public function resend(User $user, string $id): array
    {
        $tokenId = $this->tokenId($user);
        $delivery = $this->locked($user, function () use ($user, $tokenId, $id) {
            $fresh = User::findOrFail($user->id);
            $this->ensureActiveToken($fresh, $tokenId);

            return $this->issue($fresh, $this->challenge($fresh, $tokenId, $id));
        });

        return $this->deliver($user, $delivery);
    }

    public function verify(User $user, string $id, string $otp): void
    {
        $tokenId = $this->tokenId($user);
        $this->locked($user, function () use ($user, $tokenId, $id, $otp) {
            $verified = DB::transaction(function () use ($user, $tokenId, $id, $otp) {
                $fresh = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
                $this->ensureActiveToken($fresh, $tokenId);
                $challenge = $this->challenge($fresh, $tokenId, $id);
                $now = now()->timestamp;
                if ($challenge['otp_expires_at'] <= $now || $challenge['attempts'] >= self::MAX_ATTEMPTS) {
                    $this->invalid();
                }
                if (! hash_equals($challenge['otp_hash'], $this->otpHash($id, $otp))) {
                    // Return the failed attempt so it can be persisted after the transaction.
                    return false;
                }
                $fresh->forceFill([
                    'password' => $challenge['password_hash'],
                    'remember_token' => Str::random(60),
                ])->save();
                $fresh->tokens()->delete();
                Password::deleteToken($fresh);
                $this->audit->record($fresh->id, $fresh->id, 'password_changed');

                return true;
            });

            if (! $verified) {
                $this->recordFailure($user, $id);
            }
            $this->cache()->forget($this->key($user));
        });
    }

    private function recordFailure(User $user, string $id): never
    {
        $key = $this->key($user);
        $challenge = $this->cache()->get($key);
        if ($challenge && hash_equals($challenge['id'], $id)) {
            $challenge['attempts']++;
            $this->cache()->put($key, $challenge, max(1, $challenge['expires_at'] - now()->timestamp));
        }
        $this->invalid();
    }
}
