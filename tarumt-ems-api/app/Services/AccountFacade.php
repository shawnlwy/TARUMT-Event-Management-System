<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class AccountFacade
{
    private RegistrationService $registration;

    private AuthenticationService $authentication;

    private TokenService $tokens;

    public function __construct(
        RegistrationService $registration,
        AuthenticationService $authentication,
        TokenService $tokens,
        private AdminMfaChallengeService $mfaChallenges
    ) {
        $this->registration = $registration;
        $this->authentication = $authentication;
        $this->tokens = $tokens;
    }

    public function register(array $data): ?User
    {
        return $this->registration->register($data);
    }

    public function login(
        array $data,
        string $ip,
        bool $browser = false
    ): array {
        $result = $this->authentication->authenticate(
            $data['email'],
            $data['password'],
            $ip
        );

        if ($result['status'] !== 200) {
            return $result;
        }

        $user = $result['user'];

        // No full token or last_login_at until the administrator's second factor succeeds.
        if ($user->hasRole('admin') && !TokenService::skipAdminMfaForLocalBrowser($browser)) {
            return $this->mfaChallenges->start($user, $browser, (bool) ($data['remember_me'] ?? false));
        }

        return DB::transaction(function () use ($user, $data, $browser) {
            $current = User::whereKey($user->id)->lockForUpdate()->first();
            if (! $current || $current->status !== 'active'
                || $current->password !== $user->password
                || $current->role_id !== $user->role_id
                || $current->email !== $user->email
                || ($current->hasRole('admin') && !TokenService::skipAdminMfaForLocalBrowser($browser))) {
                return ['status' => 401, 'message' => 'Invalid email or password.'];
            }

            $current->last_login_at = now();
            $current->save();

            return [
                'status' => 200,
                'message' => 'Login successful.',
                'token' => $this->tokens->generate($current, $browser, (bool) ($data['remember_me'] ?? false)),
                'token_type' => 'Bearer',
                'user' => $current->load('role'),
            ];
        });
    }

    public function completeAdminMfa(string $id, bool $browser, string $code, bool $recovery): array
    {
        return $this->mfaChallenges->complete($id, $browser, $code, $recovery,
            function (User $user, bool $browser, bool $remember, array $codes): array {
                // This callback executes inside the challenge transaction, after factor consumption.
                $user->last_login_at = now();
                $user->save();

                $result = [
                    'status' => 200,
                    'message' => 'Login successful.',
                    'token' => $this->tokens->generateMfaVerifiedAdmin($user, $browser, $remember),
                    'token_type' => 'Bearer',
                    'user' => $user->load('role'),
                    '_remember' => $remember,
                ];
                if ($codes !== []) {
                    $result['recovery_codes'] = $codes;
                }
                return $result;
            });
    }

    public function logout(User $user): void
    {
        $this->tokens->revoke($user);
    }
}
