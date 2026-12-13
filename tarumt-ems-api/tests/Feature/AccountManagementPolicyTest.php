<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Contracts\AccountManagementInterface;
use App\Models\Role;
use App\Models\User;
use App\Services\AccountAuditService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use RuntimeException;
use Tests\TestCase;

class AccountManagementPolicyTest extends TestCase
{
    use RefreshDatabase;

    public function test_role_change_is_audited_and_revokes_tokens_once(): void
    {
        $admin = User::factory()->role('admin')->create();
        $member = User::factory()->create();
        $member->createToken('old-session');

        $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->patchJson("/api/admin/users/{$member->id}/role", ['role' => 'organizer'])
            ->assertOk()->assertJsonPath('user.role.name', 'organizer');

        $this->assertSame(0, $member->tokens()->count());
        $this->assertDatabaseHas('account_audit_logs', [
            'actor_id' => $admin->id,
            'target_user_id' => $member->id,
            'action' => 'role_changed',
            'old_value' => 'member',
            'new_value' => 'organizer',
        ]);

        $this->patchJson("/api/admin/users/{$member->id}/role", ['role' => 'organizer'])->assertOk();
        $this->assertDatabaseCount('account_audit_logs', 1);
    }

    public function test_admin_cannot_change_self_or_another_admin(): void
    {
        $admin = User::factory()->role('admin')->create();
        $other = User::factory()->role('admin')->create();

        foreach ([$admin, $other] as $target) {
            $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->patchJson("/api/admin/users/{$target->id}/status", ['status' => 'suspended'])
                ->assertForbidden();
            $this->assertSame('active', $target->fresh()->status);
        }
        $this->assertDatabaseCount('account_audit_logs', 0);
    }

    public function test_member_cannot_use_admin_api_or_bypass_it_through_service(): void
    {
        $member = User::factory()->create();
        $target = User::factory()->create();
        $this->actingAs($member)->getJson('/api/admin/users')->assertForbidden();

        $this->expectException(AuthorizationException::class);
        app(AccountManagementInterface::class)->changeStatus($member, $target->id, 'suspended');
    }

    public function test_stale_admin_role_cannot_authorize_a_change(): void
    {
        $admin = User::factory()->role('admin')->create()->load('role');
        $target = User::factory()->create();
        User::whereKey($admin->id)->update(['role_id' => Role::where('name', 'member')->firstOrFail()->id]);

        $this->expectException(AuthorizationException::class);
        app(AccountManagementInterface::class)->changeStatus($admin, $target->id, 'suspended');
    }

    public function test_status_change_is_audited_and_revokes_tokens(): void
    {
        $admin = User::factory()->role('admin')->create();
        $member = User::factory()->create();
        $member->createToken('old-session');
        $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->patchJson("/api/admin/users/{$member->id}/status", ['status' => 'suspended'])
            ->assertOk()->assertJsonPath('user.status', 'suspended');
        $this->assertSame(0, $member->tokens()->count());
        $this->assertDatabaseHas('account_audit_logs', [
            'actor_id' => $admin->id, 'target_user_id' => $member->id,
            'action' => 'status_changed', 'old_value' => 'active', 'new_value' => 'suspended',
        ]);
    }

    public function test_failed_audit_rolls_back_status_and_token_changes(): void
    {
        $admin = User::factory()->role('admin')->create();
        $member = User::factory()->create();
        $member->createToken('old-session');
        $this->mock(AccountAuditService::class, function ($mock) {
            $mock->shouldReceive('record')->once()->andThrow(new RuntimeException('Audit failed.'));
        });

        try {
            app(AccountManagementInterface::class)->changeStatus($admin, $member->id, 'suspended');
            $this->fail('Audit failure should abort the change.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Audit failed.', $exception->getMessage());
        }

        $this->assertSame('active', $member->fresh()->status);
        $this->assertSame(1, $member->tokens()->count());
        $this->assertDatabaseCount('account_audit_logs', 0);
    }
}
