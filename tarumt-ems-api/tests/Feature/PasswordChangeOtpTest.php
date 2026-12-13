<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Mail\PasswordChangeOtpMail;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class PasswordChangeOtpTest extends TestCase
{
    private User $user;

    private string $token;

    private const OLD_PASSWORD = 'oldpass123';

    private const NEW_PASSWORD = 'Campus@2027';

    protected function setUp(): void
    {
        parent::setUp();
        // Use a separate in-memory test database, never the team's MySQL database.
        config([
            'database.default' => 'sqlite',
            'database.connections.sqlite.url' => null,
            'database.connections.sqlite.database' => ':memory:',
            'cache.default' => 'array',
            'cache.stores.database.connection' => 'sqlite',
            'cache.stores.database.lock_connection' => 'sqlite',
            'app.key' => 'base64:'.base64_encode(random_bytes(32)),
            'hashing.bcrypt.rounds' => 4,
        ]);
        DB::purge('sqlite');
        foreach ([
            '0000_12_05_175329_create_roles_table.php',
            '0001_01_01_000000_create_users_table.php',
            '0001_01_01_000001_create_cache_table.php',
            '2026_12_05_172332_create_personal_access_tokens_table.php',
            '2026_12_12_000001_create_account_audit_logs_table.php',
            '2026_12_12_000002_add_archived_at_to_users_table.php',
        ] as $migration) {
            (require database_path('migrations/'.$migration))->up();
        }
        $role = Role::create(['name' => 'member']);
        $this->user = User::create([
            'role_id' => $role->id,
            'university_id' => '2500001',
            'full_name' => 'Test Student',
            'email' => 'test@example.com',
            'password' => Hash::make(self::OLD_PASSWORD),
            'status' => 'active',
        ]);
        $this->token = $this->user->createToken('test', ['*'], now()->addHours(8))->plainTextToken;
        Mail::fake();
    }

    private function requestOtp(string $path, array $data, ?string $token = null)
    {
        // Each request must resolve its own bearer token, not reuse a cached guard.
        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');

        return $this->postJson('/api/password/change'.$path, $data, [
            'Authorization' => 'Bearer '.($token ?? $this->token),
        ]);
    }

    private function form(array $overrides = []): array
    {
        return array_replace([
            'current_password' => self::OLD_PASSWORD,
            'password' => self::NEW_PASSWORD,
            'password_confirmation' => self::NEW_PASSWORD,
        ], $overrides);
    }

    private function start(): array
    {
        $response = $this->requestOtp('', $this->form())->assertStatus(202);
        $mail = Mail::sent(PasswordChangeOtpMail::class)->last();
        $this->assertNotNull($mail);
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $mail->otp);

        return ['challenge_id' => $response->json('challenge_id'), 'otp' => $mail->otp];
    }

    public function test_password_changes_only_after_otp_and_revokes_all_tokens(): void
    {
        $this->user->createToken('other');
        $challenge = $this->start();
        $this->assertTrue(Hash::check(self::OLD_PASSWORD, $this->user->fresh()->password));
        $this->assertSame(2, $this->user->tokens()->count());
        $this->requestOtp('/verify', $challenge)->assertOk();
        $this->assertTrue(Hash::check(self::NEW_PASSWORD, $this->user->fresh()->password));
        $this->assertSame(0, $this->user->tokens()->count());
        $this->requestOtp('/verify', $challenge)->assertUnauthorized();
    }

    public function test_current_password_and_new_password_policy_are_required(): void
    {
        $this->requestOtp('', $this->form(['current_password' => 'incorrect']))->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->requestOtp('', $this->form(['password' => 'weakpass1', 'password_confirmation' => 'weakpass1']))->assertUnprocessable()->assertJsonValidationErrors('password');
        Mail::assertNothingSent();
    }

    public function test_resend_cooldown_and_old_otp_invalidation(): void
    {
        $challenge = $this->start();
        $this->requestOtp('/resend', $challenge)->assertStatus(429);
        $this->travel(61)->seconds();
        $this->requestOtp('/resend', $challenge)->assertOk();
        $this->requestOtp('/verify', $challenge)->assertUnprocessable();
        $challenge['otp'] = Mail::sent(PasswordChangeOtpMail::class)->last()->otp;
        $this->requestOtp('/verify', $challenge)->assertOk();
    }

    public function test_otp_is_bound_to_the_initiating_token(): void
    {
        $challenge = $this->start();
        $other = $this->user->createToken('other')->plainTextToken;
        $this->requestOtp('/verify', $challenge, $other)->assertUnprocessable();
        $this->requestOtp('/resend', $challenge, $other)->assertUnprocessable();
        $this->requestOtp('/verify', $challenge)->assertOk();
    }

    public function test_five_wrong_attempts_disable_the_code(): void
    {
        $challenge = $this->start();
        $wrong = array_replace($challenge, ['otp' => $challenge['otp'] === '000000' ? '111111' : '000000']);
        for ($i = 0; $i < 5; $i++) {
            $this->requestOtp('/verify', $wrong)->assertUnprocessable();
        }
        $this->requestOtp('/verify', $challenge)->assertUnprocessable();
        $this->assertTrue(Hash::check(self::OLD_PASSWORD, $this->user->fresh()->password));
    }

    public function test_expired_otp_cannot_change_password(): void
    {
        $challenge = $this->start();
        $this->travel(301)->seconds();
        $this->requestOtp('/verify', $challenge)->assertUnprocessable();
        $this->assertTrue(Hash::check(self::OLD_PASSWORD, $this->user->fresh()->password));
    }

    public function test_changed_password_invalidates_pending_request(): void
    {
        $challenge = $this->start();
        $this->user->forceFill(['password' => Hash::make('Other@2027')])->save();
        $this->requestOtp('/verify', $challenge)->assertUnprocessable();
        $this->assertTrue(Hash::check('Other@2027', $this->user->fresh()->password));
    }

    public function test_inactive_account_cannot_verify(): void
    {
        $challenge = $this->start();
        $this->user->update(['status' => 'suspended']);
        $this->requestOtp('/verify', $challenge)->assertForbidden();
    }

    public function test_hourly_send_limit(): void
    {
        $challenge = $this->start();
        for ($i = 0; $i < 4; $i++) {
            $this->travel(61)->seconds();
            $this->requestOtp('/resend', $challenge)->assertOk();
        }
        $this->travel(61)->seconds();
        $this->requestOtp('/resend', $challenge)->assertStatus(429);
        Mail::assertSentCount(5);
    }

    public function test_reset_endpoint_also_rejects_weak_new_password(): void
    {
        $this->postJson('/api/password/reset', [
            'email' => $this->user->email,
            'token' => str_repeat('a', 64),
            'password' => 'weakpass1',
            'password_confirmation' => 'weakpass1',
        ])->assertUnprocessable()->assertJsonValidationErrors('password');
    }
}
