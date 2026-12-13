<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Mail\PasswordResetOtpMail;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class AccountRegressionTest extends TestCase
{
    private array $roles = [];

    private int $sequence = 0;

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'database.default' => 'sqlite',
            'database.connections.sqlite.url' => null,
            'database.connections.sqlite.database' => ':memory:',
            'cache.default' => 'array',
            'cache.stores.database.connection' => 'sqlite',
            'cache.stores.database.lock_connection' => 'sqlite',
            'cache.stores.database.table' => 'cache',
            'cache.stores.database.lock_table' => 'cache_locks',
            'app.key' => 'base64:'.base64_encode(random_bytes(32)),
            'hashing.bcrypt.rounds' => 4,
        ]);
        DB::purge('sqlite');
        Cache::store('array')->flush();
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
        foreach (['admin', 'member', 'organizer'] as $role) {
            $this->roles[$role] = Role::create(['name' => $role])->id;
        }
        Mail::fake();
    }

    private function account(string $role = 'member', array $overrides = []): User
    {
        $number = ++$this->sequence;

        return User::create(array_replace([
            'role_id' => $this->roles[$role],
            'university_id' => sprintf('25WMR%05d', $number),
            'full_name' => 'Test Student '.$number,
            'email' => 'account'.$number.'@example.test',
            'password' => Hash::make('Example123'),
            'faculty' => 'FOCS',
            'status' => 'active',
        ], $overrides));
    }

    private function freshGuard(): void
    {
        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');
    }

    private function headers(string $token): array
    {
        $this->freshGuard();

        return ['Authorization' => 'Bearer '.$token];
    }

    private function token(User $user): string
    {
        // This helper models a previously authenticated session; login is tested separately.
        $abilities = $user->hasRole('admin') ? ['*', \App\Services\TokenService::ADMIN_MFA_ABILITY] : ['*'];
        return $user->createToken('test', $abilities, now()->addHour())->plainTextToken;
    }

    public function test_legacy_password_can_login_and_sensitive_fields_are_hidden(): void
    {
        $user = $this->account();
        $response = $this->postJson('/api/login', [
            'email' => $user->email, 'password' => 'Example123',
        ])->assertOk()->assertJsonMissingPath('user.password')->assertJsonMissingPath('user.remember_token');
        $this->assertNotEmpty($response->json('token'));
        $this->getJson('/api/user', $this->headers($response->json('token')))
            ->assertOk()->assertJsonPath('id', $user->id)->assertJsonMissingPath('password');
    }

    public function test_null_byte_password_is_rejected_before_bcrypt(): void
    {
        $this->postJson('/api/login', [
            'email' => 'missing@example.test', 'password' => "Example\0Password",
        ])->assertUnprocessable()->assertJsonValidationErrors('password');
    }

    public function test_login_is_rate_limited_after_five_failures(): void
    {
        $user = $this->account();
        $data = ['email' => $user->email, 'password' => 'WrongPassword'];
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/login', $data)->assertUnauthorized();
        }
        $this->postJson('/api/login', $data)->assertStatus(429);
    }

    public function test_profile_allows_name_and_phone_but_not_fixed_fields(): void
    {
        $user = $this->account();
        $token = $this->token($user);
        $data = ['full_name' => 'Updated Name', 'phone' => '0123456789'];
        $this->putJson('/api/profile', $data, $this->headers($token))
            ->assertOk()->assertJsonPath('user.full_name', 'Updated Name');
        foreach (['faculty' => 'FCCI', 'email' => 'other@example.test', 'role_id' => $this->roles['admin'], 'university_id' => 'OTHER123'] as $field => $value) {
            $this->putJson('/api/profile', $data + [$field => $value], $this->headers($token))
                ->assertUnprocessable()->assertJsonValidationErrors($field);
        }
        $this->assertSame('FOCS', $user->fresh()->faculty);
        $this->assertSame('Updated Name', $user->fresh()->full_name);
    }

    public function test_admin_search_filters_and_paginates_on_server(): void
    {
        $admin = $this->account('admin');
        $token = $this->token($admin);
        for ($i = 0; $i < 16; $i++) {
            $this->account('member', ['full_name' => 'Yang '.$i]);
        }
        $this->account('member', ['full_name' => 'Yang Suspended', 'status' => 'suspended']);
        $this->account('organizer', ['full_name' => 'Yang Organizer']);
        $url = '/api/admin/users?search=y&role=member&status=active';
        $this->getJson($url, $this->headers($token))->assertOk()->assertJsonPath('total', 16)->assertJsonCount(15, 'data');
        $this->getJson($url.'&page=2', $this->headers($token))->assertOk()->assertJsonPath('current_page', 2)->assertJsonCount(1, 'data');
        $this->getJson('/api/admin/users?search=%25', $this->headers($token))->assertOk()->assertJsonPath('total', 0);
    }

    public function test_proxy_denies_non_admin_and_protects_admin_accounts(): void
    {
        $admin = $this->account('admin');
        $other = $this->account('admin');
        $member = $this->account();
        $organizer = $this->account('organizer');
        foreach ([$member, $organizer] as $user) {
            $this->getJson('/api/admin/users', $this->headers($this->token($user)))->assertForbidden();
        }
        $token = $this->token($admin);
        foreach ([$admin, $other] as $target) {
            $this->patchJson('/api/admin/users/'.$target->id.'/status', ['status' => 'suspended'], $this->headers($token))->assertForbidden();
            $this->patchJson('/api/admin/users/'.$target->id.'/role', ['role' => 'member'], $this->headers($token))->assertForbidden();
        }
    }

    public function test_role_and_status_changes_revoke_previous_tokens(): void
    {
        $admin = $this->account('admin');
        $member = $this->account();
        $adminToken = $this->token($admin);
        $old = $this->token($member);
        $this->patchJson('/api/admin/users/'.$member->id.'/role', ['role' => 'organizer'], $this->headers($adminToken))->assertOk()->assertJsonPath('user.role.name', 'organizer');
        $this->getJson('/api/user', $this->headers($old))->assertUnauthorized();
        $new = $this->token($member->fresh());
        $this->patchJson('/api/admin/users/'.$member->id.'/status', ['status' => 'suspended'], $this->headers($adminToken))->assertOk();
        $this->getJson('/api/user', $this->headers($new))->assertUnauthorized();
    }

    public function test_member_search_exposes_only_active_members_and_public_fields(): void
    {
        $organizer = $this->account('organizer', ['full_name' => 'Search Organizer']);
        $member = $this->account('member', ['full_name' => 'Search Active']);
        $this->account('member', ['full_name' => 'Search Inactive', 'status' => 'inactive']);
        $headers = $this->headers($this->token($organizer)) + [
            'X-Request-ID' => (string) Str::uuid(),
            'X-Request-Timestamp' => now()->toIso8601String(),
        ];
        $this->getJson('/api/members/search?search=Search', $headers)->assertOk()
            ->assertJsonPath('request_id', $headers['X-Request-ID'])->assertJsonPath('count', 1)
            ->assertJsonPath('data.0.id', $member->id)->assertJsonMissingPath('data.0.email');
    }

    public function test_password_reset_consumes_otp_and_authorization_and_revokes_tokens(): void
    {
        $user = $this->account();
        $oldToken = $this->token($user);
        $this->postJson('/api/password/forgot', ['email' => $user->email])->assertOk();
        $mail = Mail::sent(PasswordResetOtpMail::class)->last();
        $this->assertNotNull($mail);
        $otpData = ['email' => $user->email, 'otp' => $mail->otp];
        $authorization = $this->postJson('/api/password/verify', $otpData)->assertOk()->json('reset_token');
        $this->postJson('/api/password/verify', $otpData)->assertUnprocessable();
        $data = ['email' => $user->email, 'token' => $authorization, 'password' => 'NewCampus@2026', 'password_confirmation' => 'NewCampus@2026'];
        $this->postJson('/api/password/reset', $data)->assertOk();
        $this->postJson('/api/password/reset', $data)->assertUnprocessable();
        $this->assertTrue(Hash::check('NewCampus@2026', $user->fresh()->password));
        $this->getJson('/api/user', $this->headers($oldToken))->assertUnauthorized();
    }
}
