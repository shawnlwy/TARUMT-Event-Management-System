<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Tests: account and event visibility rules.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventSchedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Gaps found in the end-to-end review: a suspended account must not get in
 * through the door when it can't get in online, and an unpublished event
 * must stay invisible through every endpoint, not just the event page.
 */
class AccountAndVisibilityRulesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['attendance.opens_before_minutes' => 30]);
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

    public function test_a_suspended_account_cannot_be_added_as_a_walk_in(): void
    {
        [$event, , $organizer] = $this->eventWithSession();
        $suspended = User::factory()->role('member')->create(['university_id' => '24WMR99999', 'status' => 'suspended']);

        $this->actingAs($organizer)
            ->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => '24WMR99999'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('university_id');

        $this->assertDatabaseMissing('event_registrations', ['user_id' => $suspended->id]);
    }

    public function test_a_ticket_stops_working_once_its_holder_is_suspended(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $student = User::factory()->role('member')->create();
        $reg = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json();

        $student->update(['status' => 'suspended']);
        $this->travelTo($session->start_datetime);

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $reg['qr_token'], 'schedule_id' => $session->id,
        ])->assertStatus(422)->assertJsonPath('message', "This person's account is suspended, so they can't be checked in. Refer them to an administrator.");

        $this->assertDatabaseCount('attendance_logs', 0);
    }

    public function test_registration_preview_does_not_reveal_an_unpublished_event(): void
    {
        $draft = Event::factory()->create(['status' => 'draft']);
        $student = User::factory()->role('member')->create();

        $this->actingAs($student)->getJson("/api/events/{$draft->id}/registration-preview")->assertNotFound();

        $draft->update(['status' => 'published']);
        $this->actingAs($student)->getJson("/api/events/{$draft->id}/registration-preview")->assertOk();
    }

    public function test_ticket_codes_never_leave_through_check_in_records(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $student = User::factory()->role('member')->create();
        $ticket = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->assertOk()->json();
        $this->assertSame(64, strlen($ticket['qr_token'])); // the owner gets their own ticket
        $this->travelTo($session->start_datetime);

        $checkIn = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'manual', 'registration_id' => $ticket['id'], 'schedule_id' => $session->id,
        ])->assertCreated();
        $log = $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance")->assertOk();
        $admin = $this->actingAsMfaAdmin(User::factory()->role('admin')->create())->getJson("/api/registrations/{$ticket['id']}")->assertOk();

        foreach ([$checkIn, $log, $admin] as $response) {
            $this->assertStringNotContainsString($ticket['qr_token'], $response->getContent());
        }

        $this->actingAs($student)->getJson("/api/registrations/{$ticket['id']}")->assertJsonPath('qr_token', $ticket['qr_token']);
    }

    public function test_the_organisers_email_is_only_shown_to_people_who_are_signed_in(): void
    {
        [$event, , $organizer] = $this->eventWithSession();

        $this->getJson("/api/registration/events/{$event->id}")->assertOk()->assertJsonMissingPath('organizer.email');
        $this->actingAs(User::factory()->role('member')->create())->getJson("/api/registration/events/{$event->id}")
            ->assertJsonPath('organizer.email', $organizer->email);
    }
}
