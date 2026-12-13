<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Contracts\AccountManagementInterface;
use App\Models\User;
use App\Services\AccountAuditService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Tests\TestCase;

class AdminUserLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private function memberData(): array
    {
        return ['full_name' => 'New Member', 'email' => 'new-member@example.com', 'university_id' => 'WY99999999', 'faculty' => 'FOCS'];
    }

    public function test_admin_creates_member_and_sends_invitation_without_credentials(): void
    {
        Mail::shouldReceive('raw')->once();
        $admin = User::factory()->role('admin')->create();
        $response = $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->postJson('/api/admin/users', $this->memberData())
            ->assertCreated()->assertJsonPath('user.role.name', 'member')->assertJsonMissingPath('user.password');
        $this->assertDatabaseHas('account_audit_logs', ['actor_id' => $admin->id, 'target_user_id' => $response->json('user.id'), 'action' => 'user_created']);
        $this->postJson('/api/admin/users', $this->memberData())->assertUnprocessable();
    }

    public function test_mail_failure_does_not_hide_created_account(): void
    {
        Mail::shouldReceive('raw')->once()->andThrow(new RuntimeException('Mail unavailable.'));
        $admin = User::factory()->role('admin')->create();
        $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->postJson('/api/admin/users', $this->memberData())
            ->assertCreated()->assertJsonPath('invitation_sent', false);
        $this->assertDatabaseHas('users', ['email' => 'new-member@example.com']);
    }

    public function test_create_rejects_privilege_and_password_fields(): void
    {
        $admin = User::factory()->role('admin')->create();
        $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->postJson('/api/admin/users', $this->memberData() + ['role' => 'admin', 'password' => 'forbidden'])->assertUnprocessable();
        $this->assertDatabaseMissing('users', ['email' => 'new-member@example.com']);
    }

    public function test_profile_edit_is_audited_and_identity_is_protected(): void
    {
        $admin = User::factory()->role('admin')->create();
        $member = User::factory()->create();
        $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->patchJson("/api/admin/users/{$member->id}", ['full_name' => 'Updated Member', 'phone' => '0123456789'])
            ->assertOk()->assertJsonPath('user.full_name', 'Updated Member');
        $this->assertDatabaseHas('account_audit_logs', ['target_user_id' => $member->id, 'action' => 'profile_updated']);
        $this->patchJson("/api/admin/users/{$member->id}", ['full_name' => 'Updated Member', 'email' => 'other@example.com'])->assertUnprocessable();
        $this->assertSame($member->email, $member->fresh()->email);
    }

    public function test_archive_revokes_access_and_restore_requires_explicit_reactivation(): void
    {
        $admin = User::factory()->role('admin')->create();
        $member = User::factory()->create();
        $member->createToken('session');
        $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->patchJson("/api/admin/users/{$member->id}/archive")
            ->assertOk()->assertJsonPath('user.status', 'inactive');
        $this->assertNotNull($member->fresh()->archived_at);
        $this->assertSame(0, $member->tokens()->count());
        $this->patchJson("/api/admin/users/{$member->id}/status", ['status' => 'active'])->assertConflict();
        $this->getJson('/api/admin/users?status=archived')->assertOk()->assertJsonPath('total', 1);
        $this->getJson('/api/admin/users?status=inactive')->assertOk()->assertJsonPath('total', 0);
        $this->patchJson("/api/admin/users/{$member->id}/restore")->assertOk()->assertJsonPath('user.status', 'inactive')->assertJsonPath('user.archived_at', null);
        $this->patchJson("/api/admin/users/{$member->id}/status", ['status' => 'active'])->assertOk();
        $this->assertDatabaseHas('account_audit_logs', ['target_user_id' => $member->id, 'action' => 'user_archived']);
        $this->assertDatabaseHas('account_audit_logs', ['target_user_id' => $member->id, 'action' => 'user_restored']);
    }

    public function test_admin_accounts_and_non_admin_requests_are_protected(): void
    {
        $admin = User::factory()->role('admin')->create();
        $other = User::factory()->role('admin')->create();
        $member = User::factory()->create();
        $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->patchJson("/api/admin/users/{$admin->id}/archive")->assertForbidden();
        $this->patchJson("/api/admin/users/{$other->id}", ['full_name' => 'Changed'])->assertForbidden();
        $this->actingAs($member)->postJson('/api/admin/users', $this->memberData())->assertForbidden();
        $this->patchJson("/api/admin/users/{$other->id}/archive")->assertForbidden();
    }

    public function test_archive_rolls_back_if_audit_fails(): void
    {
        $admin = User::factory()->role('admin')->create();
        $member = User::factory()->create();
        $member->createToken('session');
        $this->mock(AccountAuditService::class, fn ($mock) => $mock->shouldReceive('record')->once()->andThrow(new RuntimeException('Audit failed.')));
        try {
            app(AccountManagementInterface::class)->archive($admin, $member->id);
            $this->fail('Archive should fail.');
        } catch (RuntimeException $error) {
            $this->assertSame('Audit failed.', $error->getMessage());
        }
        $this->assertNull($member->fresh()->archived_at);
        $this->assertSame('active', $member->fresh()->status);
        $this->assertSame(1, $member->tokens()->count());
    }
}
