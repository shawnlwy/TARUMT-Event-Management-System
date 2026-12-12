<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Tests: what each role can and cannot do.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Who can use which side of Module 4:
 *
 *   student / staff  → attend (register, my registrations, tickets)
 *   organizer        → attend other people's events + run their own
 *                      (participants, capacity, check-in, reports)
 *   admin            → oversee every event read-only, never attend
 */
class RoleAccessTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role): User
    {
        return User::factory()->role($role)->create();
    }

    public function test_members_can_register_but_cannot_reach_management_endpoints(): void
    {
        $event = Event::factory()->create();

        foreach ([$this->user('member'), $this->user('member')] as $user) {
            $this->actingAs($user)->postJson("/api/events/{$event->id}/register")->assertOk();
            $this->actingAs($user)->getJson('/api/my/registrations')->assertOk();

            $this->actingAs($user)->getJson('/api/organizer/events')->assertStatus(403);
            $this->actingAs($user)->getJson("/api/events/{$event->id}/participants")->assertStatus(403);
            $this->actingAs($user)->getJson("/api/events/{$event->id}/attendance-report")->assertStatus(403);
            $this->actingAs($user)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 99])->assertStatus(403);
        }
    }

    public function test_an_organizer_can_attend_someone_elses_event_and_manage_only_their_own(): void
    {
        $theirs = Event::factory()->create();
        $mine = Event::factory()->create();
        $organizer = User::find($mine->organizer_id);

        $this->actingAs($organizer)->postJson("/api/events/{$theirs->id}/register")->assertOk();
        $this->actingAs($organizer)->postJson("/api/events/{$mine->id}/register")->assertStatus(422);

        $this->actingAs($organizer)->getJson("/api/events/{$mine->id}/participants")->assertOk();
        $this->actingAs($organizer)->getJson("/api/events/{$theirs->id}/participants")->assertStatus(403);
    }

    public function test_an_admin_can_oversee_every_event_but_changes_nothing_and_never_registers(): void
    {
        $event = Event::factory()->create();
        $student = $this->user('member');
        $registration = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json();
        $admin = $this->user('admin');

        // Read-only oversight of every event.
        $this->actingAsMfaAdmin($admin)->getJson('/api/organizer/events')->assertOk()->assertJsonCount(1);
        $this->actingAsMfaAdmin($admin)->getJson("/api/events/{$event->id}/participants")->assertOk();
        $this->actingAsMfaAdmin($admin)->getJson("/api/events/{$event->id}/attendance-report")->assertOk();

        // No changes to someone else's event.
        $this->actingAsMfaAdmin($admin)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $registration['qr_token'],
        ])->assertStatus(403);
        $this->actingAsMfaAdmin($admin)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 99])->assertStatus(403);
        $this->actingAsMfaAdmin($admin)->deleteJson("/api/registrations/{$registration['id']}")->assertStatus(403);

        // Never an attendee, and never holds anyone's ticket.
        $this->actingAsMfaAdmin($admin)->postJson("/api/events/{$event->id}/register")->assertStatus(403);
        $this->actingAsMfaAdmin($admin)->getJson('/api/my/registrations')->assertStatus(403);
        $this->actingAsMfaAdmin($admin)->get("/api/registrations/{$registration['id']}/qr-code")->assertStatus(403);
    }

    public function test_a_member_not_on_the_events_staff_cannot_check_anyone_in(): void
    {
        $event = Event::factory()->create();
        $registration = $this->actingAs($this->user('member'))->postJson("/api/events/{$event->id}/register")->json();

        $this->actingAs($this->user('member'))->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $registration['qr_token'],
        ])->assertStatus(403);
    }
}
