<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Mail\AdminMfaOtpMail;
use App\Models\User;
use App\Models\UserMfaChallenge;
use App\Support\OtpCode;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

/** Internal only. Never expose start() without successful password authentication. */
class AdminMfaChallengeService
{
    private const TTL = 600;
    private const EMAIL_TTL = 300;
    private const COOLDOWN = 60;
    private const SEND_LIMIT = 5;
    private const SEND_WINDOW = 3600;
    private const FAILURE_LIMIT = 5;
    private const FAILURE_WINDOW = 900;

    public function __construct(private AdminMfaService $mfa) {}

    private function fingerprint(User $user): string
    {
        return OtpCode::digest('admin-mfa:credential:'.json_encode([
            $user->id, $user->email, $user->role_id, $user->getAuthPassword(), $user->status,
        ], JSON_THROW_ON_ERROR));
    }

    private function digest(string $id): string
    {
        return OtpCode::digest('admin-mfa:challenge:'.$id);
    }

    private function otpDigest(string $id, string $otp): string
    {
        return OtpCode::digest('admin-mfa:email:'.$id.':'.$otp);
    }

    private function error(int $status, string $message, array $extra = []): array
    {
        return ['status' => $status, 'message' => $message] + $extra;
    }

    private function activeAdmin(?User $user): bool
    {
        return $user !== null && $user->status === 'active' && $user->role?->name === 'admin';
    }

    private function save(UserMfaChallenge $row, array $data): void
    {
        $row->payload = $data;
        $row->save();
    }

    private function budgets(array $data, int $now): array
    {
        if (($data['failure_until'] ?? 0) <= $now) {
            $data['failures'] = 0;
            $data['failure_until'] = 0;
        }
        if (($data['send_until'] ?? 0) <= $now) {
            $data['sends'] = 0;
            $data['send_until'] = 0;
        }
        return $data;
    }

    private function failureLimit(array $data, int $now): ?array
    {
        if (($data['failures'] ?? 0) >= self::FAILURE_LIMIT && ($data['failure_until'] ?? 0) > $now) {
            return $this->error(429, 'Too many verification attempts. Try again later.', [
                'retry_after' => $data['failure_until'] - $now,
            ]);
        }
        return null;
    }

    private function failed(UserMfaChallenge $row, array $data): array
    {
        $now = now()->timestamp;
        $data = $this->budgets($data, $now);
        if ($data['failures'] === 0) {
            $data['failure_until'] = $now + self::FAILURE_WINDOW;
        }
        $data['failures']++;
        $limit = $this->failureLimit($data, $now);
        if ($limit !== null) {
            $row->challenge_digest = null;
            $data = $this->withoutChallenge($data);
        }
        $this->save($row, $data);
        return $limit ?? $this->error(422, 'Invalid or expired verification code.');
    }

    private function withoutChallenge(array $data): array
    {
        return array_intersect_key($data, array_flip([
            'failures', 'failure_until', 'sends', 'send_until', 'next_send',
        ]));
    }

    private function sendLimit(array $data, int $now): ?array
    {
        $retry = max(0, ($data['next_send'] ?? 0) - $now,
            ($data['sends'] ?? 0) >= self::SEND_LIMIT ? ($data['send_until'] ?? 0) - $now : 0);
        return $retry > 0 ? $this->error(429, 'Please wait before requesting another code.', ['retry_after' => $retry]) : null;
    }

    private function issueEmail(UserMfaChallenge $row, array $data, string $id, string $email): array
    {
        $now = now()->timestamp;
        do {
            $otp = OtpCode::generate();
            $digest = $this->otpDigest($id, $otp);
        } while (isset($data['otp_digest']) && hash_equals($data['otp_digest'], $digest));
        $data['otp_digest'] = $digest;
        $data['otp_expires_at'] = min($now + self::EMAIL_TTL, $data['expires_at']);
        if ($data['sends'] === 0) {
            $data['send_until'] = $now + self::SEND_WINDOW;
        }
        $data['sends']++;
        $data['next_send'] = $now + self::COOLDOWN;
        $this->save($row, $data);
        return [
            'status' => 202, 'mfa_required' => true, 'stage' => 'email',
            'challenge_id' => $id, 'expires_in' => $data['otp_expires_at'] - $now,
            'resend_after' => self::COOLDOWN,
            '_delivery' => ['email' => $email, 'otp' => $otp],
        ];
    }

    private function deliver(array $result): array
    {
        $delivery = $result['_delivery'] ?? null;
        unset($result['_delivery']);
        if ($delivery !== null) {
            try {
                Mail::to($delivery['email'])->send(new AdminMfaOtpMail($delivery['otp']));
            } catch (Throwable) {
                // Do not log the message body, email code or exception context.
                return $this->error(503, 'Unable to send the verification email. Start again later.');
            }
        }
        return $result;
    }

    /** Called only with a user returned by a successful password check. */
    public function start(User $actor, bool $browser, bool $remember): array
    {
        $result = DB::transaction(function () use ($actor, $browser, $remember) {
            $user = User::whereKey($actor->id)->lockForUpdate()->first();
            if (!$this->activeAdmin($user) || !hash_equals($this->fingerprint($user), $this->fingerprint($actor))) {
                return $this->error(403, 'Administrator authorization is no longer valid.');
            }
            $row = UserMfaChallenge::where('user_id', $user->id)->lockForUpdate()->first();
            if (!$row) {
                $row = new UserMfaChallenge;
                $row->user_id = $user->id;
                $row->payload = [];
            }
            $now = now()->timestamp;
            $data = $this->budgets($row->payload ?? [], $now);
            if ($limit = $this->failureLimit($data, $now)) {
                return $limit;
            }
            $enrolled = $user->mfaSetting()->whereNotNull('confirmed_at')->exists();
            if (!$enrolled && ($limit = $this->sendLimit($data, $now))) {
                return $limit;
            }
            $data = $this->withoutChallenge($data);
            $id = bin2hex(random_bytes(32));
            $row->challenge_digest = $this->digest($id);
            $data += [
                'stage' => $enrolled ? 'totp' : 'email',
                'expires_at' => $now + self::TTL,
                'credential' => $this->fingerprint($user),
                'browser' => $browser,
                'remember' => $browser && $remember,
            ];
            if (!$enrolled) {
                return $this->issueEmail($row, $data, $id, $user->email);
            }
            $this->save($row, $data);
            return ['status' => 202, 'mfa_required' => true, 'stage' => 'totp',
                'challenge_id' => $id, 'expires_in' => self::TTL];
        });
        // Caller must invoke start outside another transaction, so mail is sent after commit.
        return $this->deliver($result);
    }

    private function withChallenge(string $id, bool $browser, Closure $operation): array
    {
        if (!preg_match('/\A[a-f0-9]{64}\z/', $id)) {
            return $this->error(422, 'Invalid or expired MFA challenge.');
        }
        $digest = $this->digest($id);
        // Non-locking lookup first; all writes lock the user before the challenge row.
        $owner = UserMfaChallenge::where('challenge_digest', $digest)->value('user_id');
        if (!$owner) {
            return $this->error(422, 'Invalid or expired MFA challenge.');
        }
        return DB::transaction(function () use ($owner, $digest, $browser, $operation) {
            $user = User::whereKey($owner)->lockForUpdate()->first();
            $row = UserMfaChallenge::where('user_id', $owner)->lockForUpdate()->first();
            if (!$row || !is_string($row->challenge_digest) || !hash_equals($row->challenge_digest, $digest)) {
                return $this->error(422, 'Invalid or expired MFA challenge.');
            }
            $now = now()->timestamp;
            $data = $this->budgets($row->payload, $now);
            if (!$this->activeAdmin($user) || ($data['expires_at'] ?? 0) <= $now
                || !hash_equals($data['credential'] ?? '', $this->fingerprint($user))) {
                $row->challenge_digest = null;
                $this->save($row, $this->withoutChallenge($data));
                return $this->error(422, 'Invalid or expired MFA challenge.');
            }
            if (($data['browser'] ?? null) !== $browser) {
                return $this->error(422, 'Invalid MFA challenge transport.');
            }
            if ($limit = $this->failureLimit($data, $now)) {
                return $limit;
            }
            return $operation($user, $row, $data);
        });
    }

    public function resendEmail(string $id, bool $browser): array
    {
        $result = $this->withChallenge($id, $browser, function (User $user, UserMfaChallenge $row, array $data) use ($id) {
            $now = now()->timestamp;
            if ($data['stage'] !== 'email' || $user->mfaSetting()->whereNotNull('confirmed_at')->exists()) {
                return $this->error(409, 'Email verification is not available for this challenge.');
            }
            if ($data['expires_at'] - $now < self::EMAIL_TTL) {
                return $this->error(422, 'MFA challenge is expiring. Start login again.');
            }
            if ($limit = $this->sendLimit($data, $now)) {
                return $limit;
            }
            return $this->issueEmail($row, $data, $id, $user->email);
        });
        return $this->deliver($result);
    }

    public function verifyEmail(string $id, bool $browser, string $otp): array
    {
        return $this->withChallenge($id, $browser, function (User $user, UserMfaChallenge $row, array $data) use ($id, $otp) {
            if ($data['stage'] !== 'email' || $user->mfaSetting()->whereNotNull('confirmed_at')->exists()) {
                return $this->error(409, 'Email verification is not available for this challenge.');
            }
            if (!preg_match('/\A[0-9]{6}\z/', $otp) || ($data['otp_expires_at'] ?? 0) <= now()->timestamp
                || !hash_equals($data['otp_digest'] ?? '', $this->otpDigest($id, $otp))) {
                return $this->failed($row, $data);
            }
            $setup = $this->mfa->prepareEnrollment($user);
            $data['stage'] = 'enroll';
            $data['secret'] = $setup['secret'];
            unset($data['otp_digest'], $data['otp_expires_at']);
            // Rotate challenge ID once the email factor has been verified.
            $nextId = bin2hex(random_bytes(32));
            $row->challenge_digest = $this->digest($nextId);
            $this->save($row, $data);
            return ['status' => 202, 'mfa_required' => true, 'stage' => 'enroll',
                'challenge_id' => $nextId, 'secret' => $setup['secret'], 'uri' => $setup['uri'],
                'expires_in' => max(0, $data['expires_at'] - now()->timestamp)];
        });
    }

    /**
     * $finish must perform only transactional DB operations and return the login response data.
     * It runs once, inside the transaction, after a factor is consumed. Never emit a response
     * or perform remote side effects inside the callback. Only trusted server code supplies it.
     */
    public function complete(string $id, bool $browser, string $code, bool $recovery, Closure $finish): array
    {
        return $this->withChallenge($id, $browser, function (User $user, UserMfaChallenge $row, array $data) use ($code, $recovery, $finish) {
            $recoveryCodes = [];
            if ($data['stage'] === 'enroll' && !$recovery) {
                try {
                    $recoveryCodes = $this->mfa->confirmEnrollment($user, $data['secret'], $code);
                } catch (HttpExceptionInterface $e) {
                    if ($e->getStatusCode() === 422) {
                        return $this->failed($row, $data);
                    }
                    throw $e;
                }
            } elseif ($data['stage'] === 'totp') {
                $ok = $recovery ? $this->mfa->consumeRecoveryCode($user, $code) : $this->mfa->verifyTotp($user, $code);
                if (!$ok) {
                    return $this->failed($row, $data);
                }
            } else {
                return $this->error(409, 'Complete the required MFA setup step first.');
            }
            $result = $finish($user, $data['browser'], $data['remember'], $recoveryCodes);
            if (($result['status'] ?? null) !== 200) {
                throw new \LogicException('MFA completion callback must succeed or throw.');
            }
            $row->challenge_digest = null;
            $data['failures'] = 0;
            $data['failure_until'] = 0;
            $this->save($row, $this->withoutChallenge($data));
            return $result;
        });
    }
}
