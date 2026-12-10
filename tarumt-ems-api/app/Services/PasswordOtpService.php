<?php

namespace App\Services;

use App\Mail\PasswordResetOtpMail;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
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
use Throwable;

class PasswordOtpService
{
    private const OTP_TTL = 300;

    private const RESET_TOKEN_TTL = 300;

    private const RESEND_COOLDOWN = 60;

    private const MAX_ATTEMPTS = 5;

    private const MAX_SENDS = 5;

    private const SEND_WINDOW = 3600;

    private function normalizeEmail(string $email): string
    {
        return strtolower(trim($email));
    }

    private function digest(string $value): string
    {
        $key = config('app.key');

        if (! is_string($key) || $key === '') {
            throw new \RuntimeException(
                'Application encryption key is missing.'
            );
        }

        return hash_hmac('sha256', $value, $key);
    }

    private function key(string $email): string
    {
        return 'password-recovery:'.$this->digest($email);
    }

    private function cache()
    {
        return Cache::store('database');
    }

    private function fingerprint(User $user): string
    {
        return $this->digest(
            'account:'.$user->id.':'.
            $user->getAuthPassword()
        );
    }

    private function locked(string $email, callable $callback)
    {
        $store = $this->cache()->getStore();

        if (! $store instanceof LockProvider) {
            throw new \RuntimeException(
                'The cache store does not support atomic locks.'
            );
        }

        try {
            return $store
                ->lock($this->key($email).':lock', 60)
                ->block(5, $callback);
        } catch (LockTimeoutException $exception) {
            abort(
                503,
                'Please try again in a few seconds.'
            );
        }
    }

    private function tooManyRequests(int $retryAfter): never
    {
        $retryAfter = max(1, $retryAfter);

        throw new HttpResponseException(
            response()->json([
                'message' => 'Please wait before requesting another code.',
                'retry_after' => $retryAfter,
            ], 429)->header(
                'Retry-After',
                (string) $retryAfter
            )
        );
    }

    public function sendOtp(string $email): void
    {
        $email = $this->normalizeEmail($email);

        $delivery = $this->locked($email, function () use ($email) {
            $cache = $this->cache();
            $key = $this->key($email);
            $now = now()->timestamp;

            $limitKey = $key.':send-limit';

            $limits = $cache->get($limitKey, [
                'count' => 0,
                'window_end' => $now + self::SEND_WINDOW,
                'next_send' => 0,
            ]);

            if ($limits['window_end'] <= $now) {
                $limits = [
                    'count' => 0,
                    'window_end' => $now + self::SEND_WINDOW,
                    'next_send' => 0,
                ];
            }

            if ($limits['count'] >= self::MAX_SENDS) {
                $this->tooManyRequests(
                    $limits['window_end'] - $now
                );
            }

            if ($limits['next_send'] > $now) {
                $this->tooManyRequests(
                    $limits['next_send'] - $now
                );
            }

            $limits['count']++;
            $limits['next_send'] =
                $now + self::RESEND_COOLDOWN;

            $cache->put(
                $limitKey,
                $limits,
                max(1, $limits['window_end'] - $now)
            );

            $cache->forget($key.':otp');
            $cache->forget($key.':reset');

            $user = User::where('email', $email)
                ->where('status', 'active')
                ->first();

            if (! $user) {
                return null;
            }

            $otp = str_pad(
                (string) random_int(0, 999999),
                6,
                '0',
                STR_PAD_LEFT
            );

            $challengeId = Str::random(32);

            $cache->put(
                $key.':otp',
                [
                    'challenge_id' => $challengeId,

                    'otp_hash' => $this->digest(
                        'otp:'.$email.':'.
                        $challengeId.':'.$otp
                    ),

                    'attempts' => 0,

                    'expires_at' => $now + self::OTP_TTL,

                    'fingerprint' => $this->fingerprint($user),
                ],
                self::OTP_TTL
            );

            return [
                'email' => $user->email,
                'full_name' => $user->full_name,
                'otp' => $otp,
                'challenge_id' => $challengeId,
            ];
        });

        if (! $delivery) {
            return;
        }

        try {
            Mail::to($delivery['email'])->send(
                new PasswordResetOtpMail(
                    $delivery['full_name'],
                    $delivery['otp'],
                    5
                )
            );
        } catch (Throwable $exception) {

            Log::warning(
                'Password recovery email delivery failed.'
            );

            $this->locked($email, function () use (
                $email,
                $delivery
            ) {
                $key = $this->key($email).':otp';

                $current = $this->cache()->get($key);

                if (
                    $current &&
                    $current['challenge_id'] ===
                        $delivery['challenge_id']
                ) {
                    $this->cache()->forget($key);
                }
            });
        }
    }

    public function verifyOtp(
        string $email,
        string $otp
    ): ?string {
        $email = $this->normalizeEmail($email);

        return $this->locked($email, function () use (
            $email,
            $otp
        ) {
            $cache = $this->cache();
            $key = $this->key($email);
            $otpKey = $key.':otp';

            $challenge = $cache->get($otpKey);

            if (! $challenge) {
                return null;
            }

            $remaining =
                $challenge['expires_at'] - now()->timestamp;

            if (
                $remaining <= 0 ||
                $challenge['attempts'] >= self::MAX_ATTEMPTS
            ) {
                $cache->forget($otpKey);

                return null;
            }

            $user = User::where('email', $email)
                ->where('status', 'active')
                ->first();

            if (
                ! $user ||
                ! hash_equals(
                    $challenge['fingerprint'],
                    $this->fingerprint($user)
                )
            ) {
                $cache->forget($otpKey);

                return null;
            }

            $submittedHash = $this->digest(
                'otp:'.$email.':'.
                $challenge['challenge_id'].':'.$otp
            );

            if (
                ! hash_equals(
                    $challenge['otp_hash'],
                    $submittedHash
                )
            ) {
                $challenge['attempts']++;

                if (
                    $challenge['attempts'] >=
                    self::MAX_ATTEMPTS
                ) {
                    $cache->forget($otpKey);
                } else {
                    $cache->put(
                        $otpKey,
                        $challenge,
                        $remaining
                    );
                }

                return null;
            }

            $cache->forget($otpKey);

            $resetToken = bin2hex(random_bytes(32));

            $cache->put(
                $key.':reset',
                [
                    'token_hash' => $this->digest(
                        'reset:'.$email.':'.$resetToken
                    ),

                    'fingerprint' => $this->fingerprint($user),

                    'expires_at' => now()->timestamp + self::RESET_TOKEN_TTL,
                ],
                self::RESET_TOKEN_TTL
            );

            return $resetToken;
        });
    }

    public function resetPassword(
        string $email,
        string $resetToken,
        string $newPassword
    ): bool {
        $email = $this->normalizeEmail($email);

        return $this->locked($email, function () use (
            $email,
            $resetToken,
            $newPassword
        ) {
            $cache = $this->cache();
            $key = $this->key($email);
            $resetKey = $key.':reset';

            $authorization = $cache->get($resetKey);

            if (! $authorization) {
                return false;
            }

            if (
                $authorization['expires_at'] <=
                now()->timestamp
            ) {
                $cache->forget($resetKey);

                return false;
            }

            $submittedHash = $this->digest(
                'reset:'.$email.':'.$resetToken
            );

            if (
                ! hash_equals(
                    $authorization['token_hash'],
                    $submittedHash
                )
            ) {
                return false;
            }

            $user = DB::transaction(function () use (
                $email,
                $authorization,
                $newPassword
            ) {
                $user = User::where('email', $email)
                    ->where('status', 'active')
                    ->lockForUpdate()
                    ->first();

                if (
                    ! $user ||
                    ! hash_equals(
                        $authorization['fingerprint'],
                        $this->fingerprint($user)
                    )
                ) {
                    return null;
                }

                $user->forceFill([
                    'password' => Hash::make($newPassword),

                    'remember_token' => Str::random(60),
                ])->save();
                $user->tokens()->delete();
                Password::deleteToken($user);

                return $user;
            });

            $cache->forget($resetKey);
            $cache->forget($key.':otp');

            if (! $user) {
                return false;
            }

            event(new PasswordReset($user));

            return true;
        });
    }
}
