<?php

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
        TokenService $tokens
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

        return DB::transaction(function () use ($user, $data, $browser) {
            $current = User::whereKey($user->id)->lockForUpdate()->first();
            if (! $current || $current->status !== 'active'
                || $current->password !== $user->password
                || $current->role_id !== $user->role_id) {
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

    public function logout(User $user): void
    {
        $this->tokens->revoke($user);
    }
}
