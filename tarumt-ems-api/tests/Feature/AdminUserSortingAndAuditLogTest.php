<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Models\User;
use App\Services\AccountAuditService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminUserSortingAndAuditLogTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_sort_applies_before_pagination_and_keeps_filters(): void
    {
        $admin = User::factory()->role('admin')->create();
        foreach (range(20, 1) as $number) {
            User::factory()->create(['full_name' => sprintf('Sorting %02d', $number)]);
        }
        $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->getJson('/api/admin/users?search=Sorting&role=member&status=active&sort=name_asc&page=2')
            ->assertOk()->assertJsonPath('total', 20)->assertJsonPath('data.0.full_name', 'Sorting 16');
        $this->getJson('/api/admin/users?search=Sorting&sort=name_desc')
            ->assertOk()->assertJsonPath('data.0.full_name', 'Sorting 20');
        $this->getJson('/api/admin/users?sort=invalid')->assertUnprocessable();
    }

    public function test_admin_can_read_and_filter_audit_history_without_credentials(): void
    {
        $admin = User::factory()->role('admin')->create();
        $member = User::factory()->create();
        $this->actingAs($admin->withAccessToken($admin->createToken("test-mfa", ["*", \App\Services\TokenService::ADMIN_MFA_ABILITY])->accessToken), "sanctum")->patchJson("/api/admin/users/{$member->id}/status", ['status' => 'suspended'])->assertOk();
        app(AccountAuditService::class)->record($member->id, $member->id, 'password_changed');
        $this->getJson('/api/admin/audit-logs')->assertOk()
            ->assertJsonPath('total', 2)->assertJsonPath('data.0.action', 'password_changed')
            ->assertJsonPath('data.0.old_value', null)->assertJsonPath('data.0.new_value', null);
        $this->getJson('/api/admin/audit-logs?action=status_changed')->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.actor.full_name', $admin->full_name)
            ->assertJsonPath('data.0.target.full_name', $member->full_name)
            ->assertJsonPath('data.0.new_value', 'suspended')
            ->assertJsonMissingPath('data.0.actor.password')->assertJsonMissingPath('data.0.target.email');
    }

    public function test_audit_history_requires_active_admin(): void
    {
        $this->getJson('/api/admin/audit-logs')->assertUnauthorized();
        foreach (['member', 'organizer'] as $role) {
            $this->actingAs(User::factory()->role($role)->create())->getJson('/api/admin/audit-logs')->assertForbidden();
        }
        $this->actingAs(User::factory()->role('admin')->suspended()->create())
            ->getJson('/api/admin/audit-logs')->assertForbidden();
    }
}
