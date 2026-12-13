<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Mail\AdminMfaOtpMail;
use App\Models\Role;
use App\Models\User;
use App\Services\TokenService;
use App\Support\BrowserSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

class AdminMfaLoginTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'StrongTestPassword123!';
    private const BROWSER = ['X-EMS-Browser' => '1', 'Origin' => 'http://localhost:5173', 'Sec-Fetch-Site' => 'same-origin'];

    private function admin(): User
    {
        $role = Role::firstOrCreate(['name' => 'admin'], ['description' => 'Administrator']);
        return User::create([
            'role_id' => $role->id, 'university_id' => 'TESTADMIN001',
            'full_name' => 'Test Administrator', 'email' => 'admin@example.test',
            'password' => self::PASSWORD, 'status' => 'active',
        ]);
    }

    private function freshGuard(): void
    {
        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');
    }

    private function login(User $admin, array $headers = [], bool $remember = false)
    {
        $this->freshGuard();
        return $this->postJson('/api/login', ['email' => $admin->email, 'password' => self::PASSWORD,
            'remember_me' => $remember], $headers);
    }

    private function setupMfaEnrollment(string $id, array $headers = []): array
    {
        $mail = Mail::sent(AdminMfaOtpMail::class)->last();
        $this->assertNotNull($mail);
        return $this->postJson('/api/mfa/email/verify', ['challenge_id' => $id, 'otp' => $mail->otp], $headers)
            ->assertStatus(202)->assertJsonPath('stage', 'enroll')->assertJsonMissingPath('token')->json();
    }

    private function complete(array $setup, array $headers = [], array $extra = [])
    {
        return $this->postJson('/api/mfa/complete', [
            'challenge_id' => $setup['challenge_id'], 'code' => app(Google2FA::class)->getCurrentOtp($setup['secret']),
        ] + $extra, $headers);
    }

    public function test_bearer_admin_cannot_access_until_enrollment_is_complete(): void
    {
        Mail::fake();
        $admin = $this->admin();
        $old = $admin->createToken('old', ['*'])->plainTextToken;
        $this->getJson('/api/user', ['Authorization' => 'Bearer '.$old])->assertUnauthorized();
        $start = $this->login($admin)->assertStatus(202)->assertJsonPath('stage', 'email')->assertJsonMissingPath('token');
        $this->assertNull($admin->fresh()->last_login_at);
        $this->assertSame(1, $admin->tokens()->count());
        $id = $start->json('challenge_id');
        $this->postJson('/api/mfa/complete', ['challenge_id' => $id, 'code' => '123456'])->assertStatus(409);
        $setup = $this->setupMfaEnrollment($id);
        $done = $this->complete($setup)->assertOk()->assertJsonCount(8, 'recovery_codes');
        $this->assertNotNull($admin->fresh()->last_login_at);
        $this->assertSame(1, $admin->tokens()->count());
        $this->assertContains(TokenService::ADMIN_MFA_ABILITY, $admin->tokens()->first()->abilities);
        $this->freshGuard();
        $this->getJson('/api/user', ['Authorization' => 'Bearer '.$done->json('token')])->assertOk();
        $this->freshGuard();
        $this->getJson('/api/user', ['Authorization' => 'Bearer '.$old])->assertUnauthorized();
        $this->complete($setup)->assertUnprocessable();
        $next = $this->login($admin)->assertStatus(202)->assertJsonPath('stage', 'totp');
        $this->postJson('/api/mfa/complete', ['challenge_id' => $next->json('challenge_id'),
            'code' => $done->json('recovery_codes.0'), 'recovery' => true])->assertOk()->assertJsonMissingPath('recovery_codes');
        $this->assertCount(7, $admin->mfaSetting()->first()->recovery_codes);
    }

    public function test_browser_cookies_are_issued_only_after_mfa_using_original_remember_choice(): void
    {
        config(['ems_browser.origins' => ['http://localhost:5173']]);
        Mail::fake();
        $admin = $this->admin();
        $start = $this->login($admin, self::BROWSER, false)->assertStatus(202)->assertJsonMissingPath('token');
        $this->assertNull($start->getCookie(BrowserSession::TOKEN, false));
        $this->assertSame(0, $admin->tokens()->count());
        $id = $start->json('challenge_id');
        $this->postJson('/api/mfa/email/verify', ['challenge_id' => $id, 'otp' => '123456'],
            array_replace(self::BROWSER, ['Origin' => 'https://evil.example']))->assertForbidden();
        $setup = $this->setupMfaEnrollment($id, self::BROWSER);
        $this->complete($setup)->assertUnprocessable(); // cannot switch to bearer transport
        $done = $this->complete($setup, self::BROWSER, ['remember_me' => true])->assertOk()->assertJsonMissingPath('token');
        $cookie = $done->getCookie(BrowserSession::TOKEN, false);
        $this->assertNotNull($cookie);
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertSame(0, $cookie->getExpiresTime());
        $this->freshGuard();
        $this->withCredentials()->withUnencryptedCookie(BrowserSession::TOKEN, $cookie->getValue());
        $this->getJson('/api/user', self::BROWSER + ['X-EMS-Session' => $done->json('session_id')])->assertOk();
    }

    public function test_old_wildcard_token_cannot_use_admin_routes_or_browser_session(): void
    {
        config(['ems_browser.origins' => ['http://localhost:5173']]);
        $admin = $this->admin();
        $old = $admin->createToken(BrowserSession::NAME, ['*'])->plainTextToken;
        $this->getJson('/api/admin/users', ['Authorization' => 'Bearer '.$old])->assertUnauthorized();
        $this->freshGuard();
        $this->withCredentials()->withUnencryptedCookie(BrowserSession::TOKEN, $old);
        $this->getJson('/api/user', self::BROWSER + ['X-EMS-Session' => BrowserSession::id($old)])->assertUnauthorized();
    }
    public function test_venue_management_requires_admin_mfa(): void
    {
        $admin = User::factory()->role('admin')->create();
        $token = $admin->createToken('legacy', ['*'])->plainTextToken;

        $this->withToken($token)->getJson('/api/venues')->assertUnauthorized()
            ->assertJsonPath('code', 'ADMIN_MFA_REQUIRED');
        $this->withToken($token)->getJson('/api/venue-bookings')->assertUnauthorized();

        $verified = $admin->createToken('verified', [\App\Services\TokenService::ADMIN_MFA_ABILITY])->plainTextToken;
        $this->app['auth']->forgetGuards();
        $this->withToken($verified)->getJson('/api/venues')->assertOk();
        $this->withToken($verified)->getJson('/api/venue-bookings')->assertOk();
    }
}
