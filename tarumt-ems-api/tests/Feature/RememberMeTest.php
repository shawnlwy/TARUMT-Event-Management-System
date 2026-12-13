<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use App\Support\BrowserSession;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class RememberMeTest extends TestCase
{
    private User $user;

    private const HEADERS = [
        'X-EMS-Browser' => '1',
        'Origin' => 'http://localhost:5173',
        'Sec-Fetch-Site' => 'same-origin',
    ];

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'database.default' => 'sqlite',
            'database.connections.sqlite.url' => null,
            'database.connections.sqlite.database' => ':memory:',
            'cache.default' => 'array',
            'app.key' => 'base64:'.base64_encode(random_bytes(32)),
            'hashing.bcrypt.rounds' => 4,
            'ems_browser.origins' => ['http://localhost:5173'],
        ]);
        DB::purge('sqlite');
        foreach ([
            '0000_12_05_175329_create_roles_table.php',
            '0001_01_01_000000_create_users_table.php',
            '2026_12_05_172332_create_personal_access_tokens_table.php',
            '2026_12_12_000001_create_account_audit_logs_table.php',
            '2026_12_12_000002_add_archived_at_to_users_table.php',
        ] as $migration) {
            (require database_path('migrations/'.$migration))->up();
        }
        $role = Role::create(['name' => 'member']);
        $this->user = User::create([
            'role_id' => $role->id, 'university_id' => '2500001',
            'full_name' => 'Test Student', 'email' => 'test@example.com',
            'password' => Hash::make('Example123'), 'status' => 'active',
        ]);
    }

    private function freshGuard(): void
    {
        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');
    }

    private function credentials(bool $remember): array
    {
        return ['email' => $this->user->email, 'password' => 'Example123', 'remember_me' => $remember];
    }

    private function browserLogin(bool $remember = true)
    {
        $this->freshGuard();

        return $this->postJson('/api/login', $this->credentials($remember), self::HEADERS)->assertOk();
    }

    private function cookieHeaders($response): array
    {
        $token = $response->getCookie(BrowserSession::TOKEN, false)->getValue();
        $this->withCredentials()->withUnencryptedCookie(BrowserSession::TOKEN, $token);
        $this->freshGuard();

        return self::HEADERS + ['X-EMS-Session' => $response->json('session_id')];
    }

    public function test_remembered_login_has_persistent_http_only_cookie_and_no_json_token(): void
    {
        $response = $this->browserLogin();
        $response->assertJsonMissingPath('token');
        $token = $response->getCookie(BrowserSession::TOKEN, false);
        $marker = $response->getCookie(BrowserSession::MARKER, false);
        $this->assertTrue($token->isHttpOnly());
        $this->assertSame('strict', $token->getSameSite());
        $this->assertSame('/api', $token->getPath());
        $this->assertGreaterThan(now()->addDays(29)->timestamp, $token->getExpiresTime());
        $this->assertSame($response->json('session_id'), $marker->getValue());
        $this->assertFalse($marker->isHttpOnly());
        $this->assertTrue($this->user->tokens()->first()->expires_at->greaterThan(now()->addDays(29)));
        $headers = $this->cookieHeaders($response);
        $this->getJson('/api/user', $headers)->assertOk()->assertJsonPath('id', $this->user->id);
    }

    public function test_unchecked_login_uses_session_cookie_and_eight_hour_token(): void
    {
        $response = $this->browserLogin(false);
        $this->assertSame(0, $response->getCookie(BrowserSession::TOKEN, false)->getExpiresTime());
        $this->assertSame(0, $response->getCookie(BrowserSession::MARKER, false)->getExpiresTime());
        $this->assertTrue($this->user->tokens()->first()->expires_at->lessThanOrEqualTo(now()->addHours(8)));
    }

    public function test_legacy_bearer_login_contract_remains_available(): void
    {
        $response = $this->postJson('/api/login', $this->credentials(true))->assertOk();
        $this->assertNotEmpty($response->json('token'));
        $this->assertNull($response->getCookie(BrowserSession::TOKEN, false));
        $this->freshGuard();
        $this->getJson('/api/user', ['Authorization' => 'Bearer '.$response->json('token')])->assertOk();
    }

    public function test_cookie_cannot_authenticate_without_browser_headers(): void
    {
        $response = $this->browserLogin();
        $this->cookieHeaders($response);
        $this->getJson('/api/user')->assertUnauthorized();
    }

    public function test_wrong_origin_cannot_login_or_use_cookie(): void
    {
        $this->postJson('/api/login', $this->credentials(true), array_replace(self::HEADERS, ['Origin' => 'https://evil.example']))->assertForbidden();
        $response = $this->browserLogin();
        $headers = $this->cookieHeaders($response);
        $this->postJson('/api/logout', [], array_replace($headers, ['Origin' => 'https://evil.example']))->assertForbidden();
        $this->assertSame(1, $this->user->tokens()->count());
    }

    public function test_missing_origin_and_stale_marker_are_rejected(): void
    {
        $response = $this->browserLogin();
        $headers = $this->cookieHeaders($response);
        $noOrigin = $headers;
        unset($noOrigin['Origin']);
        $this->postJson('/api/logout', [], $noOrigin)->assertForbidden();
        $this->freshGuard();
        $this->getJson('/api/user', array_replace($headers, ['X-EMS-Session' => '999999999']))->assertStatus(409);
    }

    public function test_logout_revokes_persistent_token_and_clears_cookies(): void
    {
        $response = $this->browserLogin();
        $headers = $this->cookieHeaders($response);
        $logout = $this->postJson('/api/logout', [], $headers)->assertOk();
        $this->assertTrue($logout->getCookie(BrowserSession::TOKEN, false)->isCleared());
        $this->assertTrue($logout->getCookie(BrowserSession::MARKER, false)->isCleared());
        $this->assertSame(0, $this->user->tokens()->count());
        $this->freshGuard();
        $this->getJson('/api/user', $headers)->assertUnauthorized();
    }

    public function test_revoked_and_expired_cookie_tokens_cannot_restore(): void
    {
        $response = $this->browserLogin();
        $headers = $this->cookieHeaders($response);
        $this->user->tokens()->update(['expires_at' => now()->subMinute()]);
        $this->getJson('/api/user', $headers)->assertUnauthorized();
        $this->user->tokens()->delete();
        $this->freshGuard();
        $this->getJson('/api/user', $headers)->assertUnauthorized();
    }

    public function test_inactive_account_cannot_restore_session(): void
    {
        $response = $this->browserLogin();
        $headers = $this->cookieHeaders($response);
        $this->user->update(['status' => 'suspended']);
        $this->getJson('/api/user', $headers)->assertForbidden();
    }
}
