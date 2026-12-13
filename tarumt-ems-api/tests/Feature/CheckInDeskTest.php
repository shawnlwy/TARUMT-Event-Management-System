<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 * Purpose:  Tests: check-in desk (duplicates, live count).
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventSchedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The check-in desk: when a ticket can be scanned, what the scanner is told,
 * and the live count shown at the door.
 */
class CheckInDeskTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // The rule under test, independent of a local .env demo override.
        config(['attendance.opens_before_minutes' => 30]);
    }

    /** @return array{Event, EventSchedule, User, array} */
    private function sessionWithAttendee(): array
    {
        $event = Event::factory()->create(['max_capacity' => 10]);
        $session = EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Workshop',
            'start_datetime' => now()->addDay()->setTime(10, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $student = User::factory()->role('member')->create(['faculty' => 'FOCS']);
        $registration = $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->json();

        return [$event, $session, User::find($event->organizer_id), $registration];
    }

    private function scan(User $organizer, Event $event, EventSchedule $session, array $registration)
    {
        return $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $registration['qr_token'], 'schedule_id' => $session->id,
        ]);
    }

    public function test_check_in_opens_thirty_minutes_before_the_session(): void
    {
        [$event, $session, $organizer, $registration] = $this->sessionWithAttendee();

        $this->travelTo($session->start_datetime->copy()->subMinutes(45));
        $this->scan($organizer, $event, $session, $registration)
            ->assertStatus(422)
            ->assertJsonPath('message', fn ($m) => str_starts_with($m, 'Check-in for Workshop opens at'));

        $this->travelTo($session->start_datetime->copy()->subMinutes(20));
        $this->scan($organizer, $event, $session, $registration)->assertCreated();
    }

    public function test_after_the_session_a_ticket_scan_is_refused_but_a_manual_correction_is_allowed(): void
    {
        [$event, $session, $organizer, $registration] = $this->sessionWithAttendee();
        $this->travelTo($session->end_datetime->copy()->addHour());

        $this->scan($organizer, $event, $session, $registration)->assertStatus(422);

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'manual', 'registration_id' => $registration['id'], 'schedule_id' => $session->id,
        ])->assertCreated();
    }

    public function test_a_successful_scan_returns_what_door_staff_need_to_confirm_identity(): void
    {
        [$event, $session, $organizer, $registration] = $this->sessionWithAttendee();
        $this->travelTo($session->start_datetime);

        $this->scan($organizer, $event, $session, $registration)
            ->assertCreated()
            ->assertJsonPath('registration.user.faculty', 'FOCS')
            ->assertJsonPath('schedule.session_title', 'Workshop')
            ->assertJsonStructure(['registration' => ['user' => ['full_name', 'university_id', 'profile_photo_url']]]);
    }

    public function test_a_repeat_scan_says_when_and_by_whom(): void
    {
        [$event, $session, $organizer, $registration] = $this->sessionWithAttendee();
        $this->travelTo($session->start_datetime);
        $this->scan($organizer, $event, $session, $registration)->assertCreated();

        $this->scan($organizer, $event, $session, $registration)
            ->assertStatus(422)
            ->assertJsonPath('message', fn ($m) => str_starts_with($m, 'Already checked in at') && str_contains($m, $organizer->full_name));
    }

    public function test_the_door_count_is_live_and_organiser_only(): void
    {
        [$event, $session, $organizer, $registration] = $this->sessionWithAttendee();
        $this->actingAs(User::factory()->role('member')->create())->postJson("/api/events/{$event->id}/register", $this->registrationPayload());

        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/check-in-stats?schedule_id={$session->id}")
            ->assertOk()->assertExactJson(['registered' => 2, 'checked_in' => 0]);

        $this->travelTo($session->start_datetime);
        $this->scan($organizer, $event, $session, $registration);

        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/check-in-stats?schedule_id={$session->id}")
            ->assertExactJson(['registered' => 2, 'checked_in' => 1]);
        $this->actingAs(User::factory()->role('member')->create())
            ->getJson("/api/events/{$event->id}/check-in-stats?schedule_id={$session->id}")
            ->assertStatus(403);
    }
}
