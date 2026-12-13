<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Mail\PasswordChangeOtpMail;
use App\Mail\PasswordResetOtpMail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AccountPasswordAuditTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.key' => 'base64:'.base64_encode(str_repeat('a', 32))]);
        Mail::fake();
    }

    public function test_password_reset_is_audited_without_storing_credentials(): void
    {
        $member = User::factory()->create();
        $member->createToken('old-session');
        $this->postJson('/api/password/forgot', ['email' => $member->email])->assertOk();
        $otp = Mail::sent(PasswordResetOtpMail::class)->first()->otp;
        $token = $this->postJson('/api/password/verify', ['email' => $member->email, 'otp' => $otp])
            ->assertOk()->json('reset_token');
        $this->postJson('/api/password/reset', [
            'email' => $member->email, 'token' => $token,
            'password' => 'NewPass!123', 'password_confirmation' => 'NewPass!123',
        ])->assertOk();
        $this->assertTrue(Hash::check('NewPass!123', $member->fresh()->password));
        $this->assertSame(0, $member->tokens()->count());
        $this->assertDatabaseHas('account_audit_logs', [
            'actor_id' => $member->id, 'target_user_id' => $member->id,
            'action' => 'password_reset', 'old_value' => null, 'new_value' => null,
        ]);
    }

    public function test_password_change_is_audited_only_after_otp_verification(): void
    {
        $member = User::factory()->create(['password' => 'OldPass!123']);
        $token = $member->createToken('old-session')->plainTextToken;
        $id = $this->withToken($token)->postJson('/api/password/change', [
            'current_password' => 'OldPass!123',
            'password' => 'NewPass!123', 'password_confirmation' => 'NewPass!123',
        ])->assertStatus(202)->json('challenge_id');
        $this->assertDatabaseCount('account_audit_logs', 0);
        $otp = Mail::sent(PasswordChangeOtpMail::class)->first()->otp;
        $this->withToken($token)->postJson('/api/password/change/verify', [
            'challenge_id' => $id, 'otp' => $otp,
        ])->assertOk();
        $this->assertTrue(Hash::check('NewPass!123', $member->fresh()->password));
        $this->assertSame(0, $member->tokens()->count());
        $this->assertDatabaseHas('account_audit_logs', [
            'actor_id' => $member->id, 'target_user_id' => $member->id,
            'action' => 'password_changed', 'old_value' => null, 'new_value' => null,
        ]);
    }
}
