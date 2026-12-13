<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Mail\RegistrationOtpMail;
use App\Models\User;
use App\Support\OtpCode;
use Illuminate\Contracts\Cache\LockProvider;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class RegistrationOtpService
{
    private const OTP_TTL = 300;

    private const CHALLENGE_TTL = 1800;

    private const MAX_ATTEMPTS = 5;

    private const COOLDOWN = 60;

    private const MAX_SENDS = 5;

    private const SEND_WINDOW = 3600;

    public function __construct(private AccountFacade $accounts) {}

    private function digest(string $value): string
    {
        return OtpCode::digest('registration:'.$value);
    }

    private function key(string $email): string
    {
        return 'registration:'.$this->digest(strtolower(trim($email)));
    }

    private function cache()
    {
        return Cache::store(config('cache.default'));
    }

    private function locked(string $email, callable $callback)
    {
        $store = $this->cache()->getStore();
        if (! $store instanceof LockProvider) {
            throw new \RuntimeException('Cache must support atomic locks.');
        }
        try {
            return $store->lock($this->key($email).':lock', 60)->block(5, $callback);
        } catch (LockTimeoutException) {
            abort(503, 'Please try again in a few seconds.');
        }
    }

    private function reject(string $message, int $status = 422, array $extra = []): never
    {
        $response = response()->json(['message' => $message] + $extra, $status);
        if (isset($extra['retry_after'])) {
            $response->header('Retry-After', (string) $extra['retry_after']);
        }
        throw new HttpResponseException($response);
    }

    private function allowSend(string $email): void
    {
        $key = $this->key($email).':limit';
        $now = now()->timestamp;
        $limit = $this->cache()->get($key, ['count' => 0, 'end' => $now + self::SEND_WINDOW, 'next' => 0]);
        if ($limit['end'] <= $now) {
            $limit = ['count' => 0, 'end' => $now + self::SEND_WINDOW, 'next' => 0];
        }
        $retry = max(0, $limit['next'] - $now, $limit['count'] >= self::MAX_SENDS ? $limit['end'] - $now : 0);
        if ($retry > 0) {
            $this->reject('Please wait before requesting another code.', 429, ['retry_after' => $retry]);
        }
        $limit['count']++;
        $limit['next'] = $now + self::COOLDOWN;
        $this->cache()->put($key, $limit, $limit['end'] - $now);
    }

    private function checkAvailable(array $data): void
    {
        if (User::where('email', $data['email'])->orWhere('university_id', $data['university_id'])->exists()) {
            $this->reject('Email or University ID already exists.');
        }
    }

    private function issue(string $email, array $pending): array
    {
        do {
            $otp = OtpCode::generate();
            $hash = $this->digest($pending['id'].':'.$otp);
        } while (isset($pending['otp_hash']) && hash_equals($pending['otp_hash'], $hash));
        $now = now()->timestamp;
        $pending['otp_hash'] = $hash;
        $pending['attempts'] = 0;
        $pending['otp_expires_at'] = min($now + self::OTP_TTL, $pending['expires_at']);
        $this->cache()->put($this->key($email), $pending, max(1, $pending['expires_at'] - $now));

        return [
            'otp' => $otp,
            'id' => $pending['id'],
            'name' => $pending['data']['full_name'],
            'expires_at' => $pending['otp_expires_at'],
        ];
    }

    private function deliver(string $email, array $delivery): array
    {
        try {
            $message = Mail::to($email)->send(new RegistrationOtpMail($delivery['name'], $delivery['otp']));
            if ($message === null) {
                throw new \RuntimeException('No mail transport receipt was returned.');
            }

            Log::info('Registration verification email submitted to mail transport.', [
                'mailer' => config('mail.default'),
                'message_id' => $message->getMessageId(),
            ]);
        } catch (Throwable $exception) {
            Log::warning('Registration verification email delivery failed.', [
                'mailer' => config('mail.default'),
                'exception_type' => $exception::class,
            ]);
            $this->reject('Unable to send the verification email. Please try again later.', 503);
        }

        return [
            'message' => 'Verification code sent.',
            'registration_id' => $delivery['id'],
            'expires_in' => max(0, $delivery['expires_at'] - now()->timestamp),
            'resend_after' => self::COOLDOWN,
        ];
    }

    public function start(array $data): array
    {
        $email = $data['email'];
        $delivery = $this->locked($email, function () use ($email, $data) {
            $this->checkAvailable($data);
            $this->allowSend($email);
            // Only the server-generated password hash is retained.
            $pending = [
                'id' => bin2hex(random_bytes(32)),
                'expires_at' => now()->timestamp + self::CHALLENGE_TTL,
                'data' => [
                    'email' => $email,
                    'university_id' => $data['university_id'],
                    'full_name' => $data['full_name'],
                    'phone' => $data['phone'] ?? null,
                    'faculty' => $data['faculty'] ?? null,
                    'password_hash' => Hash::make($data['password']),
                ],
            ];

            return $this->issue($email, $pending);
        });

        return $this->deliver($email, $delivery);
    }

    private function pending(string $email, string $id): array
    {
        $pending = $this->cache()->get($this->key($email));
        if (! $pending || $pending['expires_at'] <= now()->timestamp || ! hash_equals($pending['id'], $id)) {
            $this->reject('Registration verification has expired. Start registration again.');
        }

        return $pending;
    }

    public function resend(string $email, string $id): array
    {
        $delivery = $this->locked($email, function () use ($email, $id) {
            $pending = $this->pending($email, $id);
            if ($pending['expires_at'] - now()->timestamp < self::OTP_TTL) {
                $this->reject('Registration verification has expired. Start registration again.');
            }
            $this->checkAvailable($pending['data']);
            $this->allowSend($email);

            return $this->issue($email, $pending);
        });

        return $this->deliver($email, $delivery);
    }

    public function verify(string $email, string $id, string $otp): User
    {
        return $this->locked($email, function () use ($email, $id, $otp) {
            $pending = $this->pending($email, $id);
            $now = now()->timestamp;
            if ($pending['otp_expires_at'] <= $now || $pending['attempts'] >= self::MAX_ATTEMPTS) {
                $this->reject('The verification code is incorrect or expired.');
            }
            if (! hash_equals($pending['otp_hash'], $this->digest($id.':'.$otp))) {
                $pending['attempts']++;
                $this->cache()->put($this->key($email), $pending, max(1, $pending['expires_at'] - $now));
                $this->reject('The verification code is incorrect or expired.');
            }
            $this->checkAvailable($pending['data']);
            // Database unique constraints also protect concurrent registrations.
            $user = $this->accounts->register($pending['data']);
            if (! $user) {
                $this->reject('Registration is temporarily unavailable.', 503);
            }
            $this->cache()->forget($this->key($email));

            return $user;
        });
    }
}
