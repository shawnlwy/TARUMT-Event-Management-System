<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 * Purpose:  Tests: multi-session check-in and time windows.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventSchedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Covers the multi-session (event_schedules) path of attendance tracking:
 * an organizer running check-in at a specific session must say which
 * session, a participant can attend more than one session of the same
 * event, and the report breaks attendance down per session.
 */
class AttendanceScheduleTest extends TestCase
{
    use RefreshDatabase;

    private function registerStudent(Event $event): array
    {
        $student = User::factory()->role('member')->create();

        $registration = $this->actingAs($student)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();

        return [$student, $registration];
    }

    public function test_schedules_are_publicly_listable_for_an_event(): void
    {
        $event = Event::factory()->create();
        $morning = EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Morning',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);

        $response = $this->getJson("/api/events/{$event->id}/schedules");

        $response->assertOk();
        $response->assertJsonFragment(['id' => $morning->id, 'session_title' => 'Morning']);
    }

    public function test_check_in_without_a_session_is_rejected_when_event_has_several(): void
    {
        $event = Event::factory()->create();
        EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Morning',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Afternoon',
            'start_datetime' => now()->addDay()->setTime(14, 0),
            'end_datetime' => now()->addDay()->setTime(17, 0),
        ]);
        $organizer = User::find($event->organizer_id);
        [, $registration] = $this->registerStudent($event);

        $response = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $registration['qr_token'],
        ]);

        $response->assertStatus(422);
    }

    public function test_check_in_with_a_session_from_another_event_is_rejected(): void
    {
        $event = Event::factory()->create();
        EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Morning',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $otherEvent = Event::factory()->create();
        $foreignSchedule = EventSchedule::create([
            'event_id' => $otherEvent->id,
            'session_title' => 'Unrelated session',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $organizer = User::find($event->organizer_id);
        [, $registration] = $this->registerStudent($event);

        $response = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $registration['qr_token'],
            'schedule_id' => $foreignSchedule->id,
        ]);

        $response->assertStatus(422);
    }

    public function test_a_participant_can_be_checked_into_each_session_independently(): void
    {
        $event = Event::factory()->create();
        $morning = EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Morning',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $afternoon = EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Afternoon',
            'start_datetime' => now()->addDay()->setTime(14, 0),
            'end_datetime' => now()->addDay()->setTime(17, 0),
        ]);
        $organizer = User::find($event->organizer_id);
        [, $registration] = $this->registerStudent($event);

        // Check-in only opens around each session (see AttendanceService),
        // so the clock moves to each session as the day goes on.
        $this->travelTo($morning->start_datetime);
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $registration['qr_token'],
            'schedule_id' => $morning->id,
        ])->assertCreated();

        // Re-scanning the same session must be rejected as a duplicate.
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $registration['qr_token'],
            'schedule_id' => $morning->id,
        ])->assertStatus(422)->assertJsonPath('message', fn ($m) => str_starts_with($m, 'Already checked in at'));

        // Same participant, same event, *different* session — must succeed,
        // not be rejected as a duplicate check-in.
        $this->travelTo($afternoon->start_datetime);
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $registration['qr_token'],
            'schedule_id' => $afternoon->id,
        ])->assertCreated();

        $this->assertSame(2, \App\Models\AttendanceLog::where('registration_id', $registration['id'])->count());
    }

    public function test_attendance_report_breaks_down_by_session(): void
    {
        $event = Event::factory()->create();
        $morning = EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Morning',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $afternoon = EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Afternoon',
            'start_datetime' => now()->addDay()->setTime(14, 0),
            'end_datetime' => now()->addDay()->setTime(17, 0),
        ]);
        $organizer = User::find($event->organizer_id);
        [, $attendsBoth] = $this->registerStudent($event);
        [, $attendsMorningOnly] = $this->registerStudent($event);

        $this->travelTo($morning->start_datetime);
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $attendsBoth['qr_token'], 'schedule_id' => $morning->id,
        ])->assertCreated();
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $attendsMorningOnly['qr_token'], 'schedule_id' => $morning->id,
        ])->assertCreated();
        $this->travelTo($afternoon->start_datetime);
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $attendsBoth['qr_token'], 'schedule_id' => $afternoon->id,
        ])->assertCreated();

        $response = $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance-report");

        $response->assertOk();
        $response->assertJsonPath('is_multi_session', true);
        $response->assertJsonPath('registered_count', 2);
        $response->assertJsonPath('attended_count', 2); // attended at least one session

        $sessions = collect($response->json('sessions'));
        $this->assertSame(2, $sessions->firstWhere('session_title', 'Morning')['attended_count']);
        $this->assertSame(1, $sessions->firstWhere('session_title', 'Afternoon')['attended_count']);
    }

    public function test_an_event_with_exactly_one_schedule_is_not_flagged_as_multi_session(): void
    {
        // A "single-session" event still needs a real date, which only lives
        // in event_schedules — but with nothing to compare it against, it
        // should read like a normal one-flag event, not a multi-session one.
        $event = Event::factory()->create();
        EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Full Session',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $organizer = User::find($event->organizer_id);

        $response = $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance-report");

        $response->assertOk();
        $response->assertJsonPath('is_multi_session', false);
    }

    public function test_an_event_with_one_session_checks_in_without_naming_it(): void
    {
        $event = Event::factory()->create();
        EventSchedule::where('event_id', $event->id)->delete();
        $only = EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Main',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $organizer = User::find($event->organizer_id);
        [, $registration] = $this->registerStudent($event);

        $this->travelTo($only->start_datetime);
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $registration['qr_token'],
        ])->assertCreated();

        $this->assertSame($only->id, \App\Models\AttendanceLog::where('registration_id', $registration['id'])->value('schedule_id'));
    }
}
