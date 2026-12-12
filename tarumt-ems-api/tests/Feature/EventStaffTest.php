<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  Tests: event staff applications and permissions.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventSchedule;
use App\Models\EventStaff;
use App\Models\User;
use App\Notifications\StaffApplicationChanged;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * Event Staff: a staff member applies to help run an event, the organizer
 * approves, and the helper can then check attendees in — at that event only,
 * and nothing beyond checking in.
 */
class EventStaffTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['attendance.opens_before_minutes' => 30]);
        Notification::fake();
    }

    /** @return array{Event, EventSchedule, User} */
    private function eventWithSession(): array
    {
        $event = Event::factory()->create(['max_capacity' => 10]);
        $session = EventSchedule::create([
            'event_id' => $event->id, 'session_title' => 'Main',
            'start_datetime' => now()->addHours(2), 'end_datetime' => now()->addHours(4),
        ]);

        return [$event, $session, User::find($event->organizer_id)];
    }

    private function approvedStaff(Event $event, User $organizer): User
    {
        $staff = User::factory()->role('member')->create();
        $application = $this->actingAs($staff)->postJson("/api/events/{$event->id}/staff-applications")->json();
        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/staff/{$application['id']}", ['decision' => 'approve'])->assertOk();

        return $staff;
    }

    public function test_a_staff_member_applies_and_the_organizer_hears_about_it(): void
    {
        [$event, , $organizer] = $this->eventWithSession();
        $staff = User::factory()->role('member')->create();

        $this->actingAs($staff)
            ->postJson("/api/events/{$event->id}/staff-applications", ['message' => '<b>I ran the door</b> at last year\'s fair'])
            ->assertCreated()
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('message', "I ran the door at last year's fair");

        Notification::assertSentTo($organizer, StaffApplicationChanged::class, fn ($n) => $n->kind === 'applied');

        $this->actingAs($staff)->postJson("/api/events/{$event->id}/staff-applications")->assertStatus(422);
        $this->actingAs($staff)->getJson("/api/registration/events/{$event->id}")->assertJsonPath('my_staff_application.status', 'pending');
    }

    public function test_my_events_shows_how_many_staff_applications_wait_for_a_decision(): void
    {
        [$event, , $organizer] = $this->eventWithSession();
        $this->actingAs(User::factory()->role('member')->create())->postJson("/api/events/{$event->id}/staff-applications")->assertCreated();
        $this->actingAs(User::factory()->role('member')->create())->postJson("/api/events/{$event->id}/staff-applications")->assertCreated();
        $this->approvedStaff($event, $organizer); // decided, so not counted

        $this->actingAs($organizer)->getJson('/api/organizer/events')
            ->assertOk()
            ->assertJsonPath('0.pending_staff_count', 2);
    }

    public function test_only_members_can_apply_and_only_to_a_running_event(): void
    {
        [$event] = $this->eventWithSession();

        // Organizers run their own events and admins only oversee, so
        // neither applies to help at someone else's.
        foreach (['organizer', 'admin'] as $role) {
            $user = User::factory()->role($role)->create();
            ($role === 'admin' ? $this->actingAsMfaAdmin($user) : $this->actingAs($user))
                ->postJson("/api/events/{$event->id}/staff-applications")->assertForbidden();
        }

        $draft = Event::factory()->create(['status' => 'draft']);
        $this->actingAs(User::factory()->role('member')->create())
            ->postJson("/api/events/{$draft->id}/staff-applications")->assertStatus(422);
    }

    public function test_approved_staff_can_check_people_in_at_that_event_only(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        [$other, $otherSession] = $this->eventWithSession();
        $staff = $this->approvedStaff($event, $organizer);
        Notification::assertSentTo($staff, StaffApplicationChanged::class, fn ($n) => $n->kind === 'approved');

        $student = User::factory()->role('member')->create();
        $ticket = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json('qr_token');
        $otherTicket = $this->actingAs($student)->postJson("/api/events/{$other->id}/register", ['acknowledge_clash' => true])->json('qr_token');
        $this->travelTo($session->start_datetime);

        $this->actingAs($staff)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $ticket, 'schedule_id' => $session->id,
        ])->assertCreated()->assertJsonPath('checked_in_by', $staff->id);

        $this->actingAs($staff)->postJson("/api/events/{$other->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $otherTicket, 'schedule_id' => $otherSession->id,
        ])->assertForbidden();
    }

    public function test_only_the_organizer_can_add_attendance_after_a_session_ends(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $staff = $this->approvedStaff($event, $organizer);
        $student = User::factory()->role('member')->create();
        $registrationId = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json('id');
        $this->travelTo($session->end_datetime->copy()->addHours(3));

        $manual = ['method' => 'manual', 'registration_id' => $registrationId, 'schedule_id' => $session->id];

        $this->actingAs($staff)->postJson("/api/events/{$event->id}/check-in", $manual)
            ->assertStatus(422)
            ->assertJsonPath('message', fn ($m) => str_contains($m, 'Only the organiser'));

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", $manual)
            ->assertCreated()->assertJsonPath('check_in_method', 'manual');
    }

    public function test_staff_can_still_check_in_by_hand_while_the_session_is_on(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $staff = $this->approvedStaff($event, $organizer);
        $student = User::factory()->role('member')->create();
        $registrationId = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json('id');
        $this->travelTo($session->start_datetime->copy()->addMinutes(20));

        $this->actingAs($staff)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'manual', 'registration_id' => $registrationId, 'schedule_id' => $session->id,
        ])->assertCreated();
    }

    public function test_a_staff_member_not_approved_cannot_check_anyone_in(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $pending = User::factory()->role('member')->create();
        $this->actingAs($pending)->postJson("/api/events/{$event->id}/staff-applications");

        $student = User::factory()->role('member')->create();
        $ticket = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json('qr_token');
        $this->travelTo($session->start_datetime);

        $this->actingAs($pending)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $ticket, 'schedule_id' => $session->id,
        ])->assertForbidden();
    }

    public function test_staff_only_check_in_they_do_not_manage_the_event(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $staff = $this->approvedStaff($event, $organizer);
        $student = User::factory()->role('member')->create();
        $this->actingAs($student)->postJson("/api/events/{$event->id}/register");

        $participants = $this->actingAs($staff)->getJson("/api/events/{$event->id}/participants")->assertOk()->json();
        $this->assertArrayNotHasKey('email', $participants[0]['user']);

        $this->actingAs($staff)->getJson("/api/events/{$event->id}/participants/export")->assertForbidden();
        $this->actingAs($staff)->getJson("/api/events/{$event->id}/attendance-report")->assertForbidden();
        $this->actingAs($staff)->getJson("/api/events/{$event->id}/staff")->assertForbidden();
        $this->actingAs($staff)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 50])->assertForbidden();
        $this->actingAs($staff)->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => $student->university_id])->assertForbidden();
    }

    public function test_only_the_organizer_decides_and_undoing_a_check_in_stays_with_them(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $staff = User::factory()->role('member')->create();
        $application = $this->actingAs($staff)->postJson("/api/events/{$event->id}/staff-applications")->json();

        $this->actingAs(User::factory()->role('organizer')->create())
            ->patchJson("/api/events/{$event->id}/staff/{$application['id']}", ['decision' => 'approve'])->assertForbidden();
        $this->actingAsMfaAdmin(User::factory()->role('admin')->create())
            ->patchJson("/api/events/{$event->id}/staff/{$application['id']}", ['decision' => 'approve'])->assertForbidden();

        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/staff/{$application['id']}", ['decision' => 'approve'])->assertOk();

        $student = User::factory()->role('member')->create();
        $ticket = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json('qr_token');
        $this->travelTo($session->start_datetime);
        $log = $this->actingAs($staff)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $ticket, 'schedule_id' => $session->id,
        ])->json();

        $this->actingAs($staff)->deleteJson("/api/events/{$event->id}/attendance/{$log['id']}")->assertForbidden();
    }

    public function test_a_rejection_is_final_but_a_withdrawal_can_be_undone(): void
    {
        [$event, , $organizer] = $this->eventWithSession();
        $rejected = User::factory()->role('member')->create();
        $id = $this->actingAs($rejected)->postJson("/api/events/{$event->id}/staff-applications")->json('id');
        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/staff/{$id}", ['decision' => 'reject'])->assertOk();
        $this->actingAs($rejected)->postJson("/api/events/{$event->id}/staff-applications")->assertStatus(422);

        $changedMind = User::factory()->role('member')->create();
        $this->actingAs($changedMind)->postJson("/api/events/{$event->id}/staff-applications");
        $this->actingAs($changedMind)->deleteJson("/api/events/{$event->id}/staff-applications")->assertJsonPath('status', 'withdrawn');
        $this->actingAs($changedMind)->postJson("/api/events/{$event->id}/staff-applications")->assertCreated()->assertJsonPath('status', 'pending');
    }

    public function test_removing_a_helper_takes_away_check_in_straight_away(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $staff = $this->approvedStaff($event, $organizer);
        $application = EventStaff::where('user_id', $staff->id)->first();

        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/staff/{$application->id}", ['decision' => 'revoke'])
            ->assertOk()->assertJsonPath('status', 'revoked');

        $student = User::factory()->role('member')->create();
        $ticket = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json('qr_token');
        $this->travelTo($session->start_datetime);
        $this->actingAs($staff)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $ticket, 'schedule_id' => $session->id,
        ])->assertForbidden();
    }

    public function test_nobody_can_check_themselves_in(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $staff = $this->approvedStaff($event, $organizer);
        $ticket = $this->actingAs($staff)->postJson("/api/events/{$event->id}/register")->assertOk()->json('qr_token');
        $this->travelTo($session->start_datetime);

        $this->actingAs($staff)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $ticket, 'schedule_id' => $session->id,
        ])->assertStatus(422)->assertJsonPath('message', "You can't check yourself in. Ask the organiser or another staff member.");

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $ticket, 'schedule_id' => $session->id,
        ])->assertCreated();
    }

    public function test_my_staff_events_lists_my_applications(): void
    {
        [$event, , $organizer] = $this->eventWithSession();
        $staff = $this->approvedStaff($event, $organizer);

        $this->actingAs($staff)->getJson('/api/my/staff-events')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.status', 'approved')
            ->assertJsonPath('0.event.id', $event->id);
    }
}
