<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Mail\AdminMfaOtpMail;
use App\Models\Role;
use App\Models\User;
use App\Models\UserMfaChallenge;
use App\Services\AdminMfaChallengeService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

class AdminMfaChallengeServiceTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        $role = Role::firstOrCreate(['name' => 'admin'], ['description' => 'Administrator']);
        return User::create([
            'role_id' => $role->id, 'university_id' => 'TESTADMIN001',
            'full_name' => 'Test Administrator', 'email' => 'admin@example.test',
            'password' => 'StrongTestPassword123!', 'status' => 'active',
        ]);
    }

    private function service(): AdminMfaChallengeService
    {
        return app(AdminMfaChallengeService::class);
    }

    private function finish(): \Closure
    {
        return fn (User $user, bool $browser, bool $remember, array $codes) => [
            'status' => 200, 'user_id' => $user->id, 'browser' => $browser,
            'remember' => $remember, 'recovery_codes' => $codes,
        ];
    }

    private function latestOtp(): string
    {
        return Mail::sent(AdminMfaOtpMail::class)->last()->otp;
    }

    private function enroll(User $admin): array
    {
        $start = $this->service()->start($admin, true, true);
        $this->assertSame(202, $start['status']);
        $setup = $this->service()->verifyEmail($start['challenge_id'], true, $this->latestOtp());
        $this->assertSame('enroll', $setup['stage']);
        $code = app(Google2FA::class)->getCurrentOtp($setup['secret']);
        $result = $this->service()->complete($setup['challenge_id'], true, $code, false, $this->finish());
        $this->assertSame(200, $result['status']);
        return [$start, $setup, $result];
    }

    public function test_enrollment_requires_email_and_totp_and_consumes_challenge(): void
    {
        Mail::fake();
        $admin = $this->admin();
        $start = $this->service()->start($admin, true, true);
        $this->assertSame('email', $start['stage']);
        $this->assertArrayNotHasKey('secret', $start);
        $this->assertArrayNotHasKey('_delivery', $start);
        Mail::assertSent(AdminMfaOtpMail::class, fn ($mail) => $mail->hasTo($admin->email));
        $this->assertSame(409, $this->service()->complete($start['challenge_id'], true, '123456', false, $this->finish())['status']);
        $setup = $this->service()->verifyEmail($start['challenge_id'], true, $this->latestOtp());
        $this->assertSame('enroll', $setup['stage']);
        $this->assertNotSame($start['challenge_id'], $setup['challenge_id']);
        $this->assertSame(422, $this->service()->verifyEmail($start['challenge_id'], true, $this->latestOtp())['status']);
        $this->assertStringNotContainsString($setup['secret'], DB::table('user_mfa_challenges')->value('payload'));
        $code = app(Google2FA::class)->getCurrentOtp($setup['secret']);
        $result = $this->service()->complete($setup['challenge_id'], true, $code, false, $this->finish());
        $this->assertSame(200, $result['status']);
        $this->assertTrue($result['remember']);
        $this->assertCount(8, $result['recovery_codes']);
        $this->assertNotNull($admin->mfaSetting()->first()->confirmed_at);
        $this->assertSame(422, $this->service()->complete($setup['challenge_id'], true, $code, false, $this->finish())['status']);
        $this->assertSame(0, $admin->tokens()->count());
    }

    public function test_enrolled_admin_uses_totp_or_single_use_recovery_not_email(): void
    {
        Mail::fake();
        $admin = $this->admin();
        [, , $enrolled] = $this->enroll($admin);
        $start = $this->service()->start($admin, true, false);
        $this->assertSame('totp', $start['stage']);
        $this->assertSame(409, $this->service()->verifyEmail($start['challenge_id'], true, '123456')['status']);
        Mail::assertSentCount(1);
        $recovery = $enrolled['recovery_codes'][0];
        $result = $this->service()->complete($start['challenge_id'], true, $recovery, true, $this->finish());
        $this->assertSame(200, $result['status']);
        $this->assertFalse($result['remember']);
        $next = $this->service()->start($admin, true, false);
        $this->assertSame(422, $this->service()->complete($next['challenge_id'], true, $recovery, true, $this->finish())['status']);
        $this->assertCount(7, $admin->mfaSetting()->first()->recovery_codes);
    }

    public function test_resend_has_cooldown_and_invalidates_previous_otp(): void
    {
        Mail::fake();
        $start = $this->service()->start($this->admin(), true, false);
        $old = $this->latestOtp();
        $this->assertSame(429, $this->service()->resendEmail($start['challenge_id'], true)['status']);
        $this->travel(61)->seconds();
        $this->assertSame(202, $this->service()->resendEmail($start['challenge_id'], true)['status']);
        $this->assertNotSame($old, $this->latestOtp());
        $this->assertSame(422, $this->service()->verifyEmail($start['challenge_id'], true, $old)['status']);
        $this->assertSame('enroll', $this->service()->verifyEmail($start['challenge_id'], true, $this->latestOtp())['stage']);
    }

    public function test_failure_budget_survives_starting_a_new_challenge(): void
    {
        Mail::fake();
        $admin = $this->admin();
        $start = $this->service()->start($admin, true, false);
        for ($i = 0; $i < 5; $i++) {
            $result = $this->service()->verifyEmail($start['challenge_id'], true, 'invalid');
            $this->assertSame($i === 4 ? 429 : 422, $result['status']);
        }
        $this->travel(61)->seconds();
        $this->assertSame(429, $this->service()->start($admin, true, false)['status']);
        $this->assertNull(UserMfaChallenge::first()->challenge_digest);
    }

    public function test_expired_challenge_and_changed_credentials_are_rejected(): void
    {
        Mail::fake();
        $admin = $this->admin();
        $start = $this->service()->start($admin, false, false);
        $this->assertSame(422, $this->service()->verifyEmail($start['challenge_id'], true, $this->latestOtp())['status']);
        $this->travel(601)->seconds();
        $this->assertSame(422, $this->service()->verifyEmail($start['challenge_id'], false, $this->latestOtp())['status']);
        $next = $this->service()->start($admin, false, false);
        $admin->password = 'DifferentStrongPassword123!';
        $admin->save();
        $this->assertSame(422, $this->service()->verifyEmail($next['challenge_id'], false, $this->latestOtp())['status']);
    }
}
