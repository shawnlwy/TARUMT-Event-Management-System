<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.5 Participant & Capacity Management
 *           2.7 Attendance Tracking & Event Staff
 * Purpose:  Tests: walk-ins and undoing a check-in.
 */

namespace Tests\Feature;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Tools for the day of the event: undoing a mistaken check-in, adding a
 * walk-in, exporting the roster, and replacing a leaked ticket.
 */
class OnSiteToolsTest extends TestCase
{
    use RefreshDatabase;

    private string $auditFile;

    protected function setUp(): void
    {
        parent::setUp();
        $this->auditFile = tempnam(sys_get_temp_dir(), 'audit');
        config(['attendance.opens_before_minutes' => 30, 'attendance.audit_log' => $this->auditFile]);
    }

    protected function tearDown(): void
    {
        @unlink($this->auditFile);
        parent::tearDown();
    }

    private function student(array $attributes = []): User
    {
        return User::factory()->role('member')->create($attributes);
    }

    /** @return array{Event, EventSchedule, User} */
    private function eventWithSession(int $capacity = 10): array
    {
        $event = Event::factory()->create(['max_capacity' => $capacity]);
        $session = EventSchedule::create([
            'event_id' => $event->id, 'session_title' => 'Main',
            'start_datetime' => now()->addHours(2), 'end_datetime' => now()->addHours(4),
        ]);

        return [$event, $session, User::find($event->organizer_id)];
    }

    // --- Undo a check-in ------------------------------------------------------

    public function test_the_organiser_can_undo_a_mistaken_check_in_and_it_is_audited(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $student = $this->student(['university_id' => '24WMR12345']);
        $reg = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json();
        $this->travelTo($session->start_datetime);
        $log = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $reg['qr_token'], 'schedule_id' => $session->id,
        ])->assertCreated()->json();

        $this->actingAs($organizer)
            ->deleteJson("/api/events/{$event->id}/attendance/{$log['id']}", ['reason' => 'Scanned the wrong person'])
            ->assertOk();

        $this->assertDatabaseMissing('attendance_logs', ['id' => $log['id']]);
        $audit = file_get_contents($this->auditFile);
        $this->assertStringContainsString('check-in undone', $audit);
        $this->assertStringContainsString('24WMR12345', $audit);
        $this->assertStringContainsString('Scanned the wrong person', $audit);
        $this->assertStringContainsString($organizer->full_name, $audit);

        // …and they can be checked in again correctly.
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $reg['qr_token'], 'schedule_id' => $session->id,
        ])->assertCreated();
    }

    public function test_only_this_events_organiser_can_undo_and_only_this_events_records(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        [$other, $otherSession, $otherOrganizer] = $this->eventWithSession();
        $reg = $this->actingAs($this->student())->postJson("/api/events/{$event->id}/register")->json();
        $this->travelTo($session->start_datetime);
        $log = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $reg['qr_token'], 'schedule_id' => $session->id,
        ])->json();

        $this->actingAs($otherOrganizer)->deleteJson("/api/events/{$event->id}/attendance/{$log['id']}")->assertStatus(403);
        $this->actingAsMfaAdmin(User::factory()->role('admin')->create())->deleteJson("/api/events/{$event->id}/attendance/{$log['id']}")->assertStatus(403);
        // Reaching this event's record through another event's URL.
        $this->actingAs($otherOrganizer)->deleteJson("/api/events/{$other->id}/attendance/{$log['id']}")->assertNotFound();

        $this->assertDatabaseHas('attendance_logs', ['id' => $log['id']]);
    }

    // --- Walk-ins ---------------------------------------------------------------

    public function test_a_walk_in_can_be_looked_up_and_added_to_a_free_seat_even_after_the_event_started(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $walkIn = $this->student(['university_id' => '24WMR99999', 'faculty' => 'FOCS']);
        $this->travelTo($session->start_datetime->copy()->addMinutes(10));

        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/walk-ins/lookup?university_id=24WMR99999")
            ->assertOk()
            ->assertJsonPath('full_name', $walkIn->full_name)
            ->assertJsonPath('current_status', null)
            ->assertJsonMissingPath('email');

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", [
            'university_id' => '24WMR99999', 'check_in' => true, 'schedule_id' => $session->id,
        ])->assertCreated()->assertJsonPath('checked_in', true);

        $registration = EventRegistration::where('event_id', $event->id)->where('user_id', $walkIn->id)->first();
        $this->assertSame('registered', $registration->status);
        $this->assertSame(1, AttendanceLog::where('registration_id', $registration->id)->count());
    }

    public function test_a_walk_in_never_overbooks_or_skips_the_queue(): void
    {
        [$event, , $organizer] = $this->eventWithSession(1);
        $this->actingAs($this->student())->postJson("/api/events/{$event->id}/register");
        $waiting = $this->student(['university_id' => 'WAITING0001']);
        $this->actingAs($waiting)->postJson("/api/events/{$event->id}/register");
        $this->student(['university_id' => 'WALKIN00001']);

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => 'WALKIN00001'])
            ->assertJsonValidationErrors('university_id');
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => 'WAITING0001'])
            ->assertJsonValidationErrors('university_id');
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => 'NOSUCHID'])
            ->assertJsonValidationErrors('university_id');

        $this->assertSame(1, EventRegistration::where('event_id', $event->id)->where('status', 'registered')->count());
    }

    public function test_a_walk_in_added_before_doors_open_keeps_the_seat_and_says_why_not_checked_in(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $this->student(['university_id' => 'EARLY00001']);

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", [
            'university_id' => 'EARLY00001', 'check_in' => true, 'schedule_id' => $session->id,
        ])->assertCreated()
            ->assertJsonPath('checked_in', false)
            ->assertJsonPath('check_in_error', fn ($m) => str_starts_with($m, 'Check-in for Main opens at'));
    }

    public function test_only_the_events_organiser_can_add_walk_ins(): void
    {
        [$event] = $this->eventWithSession();
        $this->student(['university_id' => 'SOMEONE0001']);

        $this->actingAs($this->student())->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => 'SOMEONE0001'])->assertStatus(403);
        $this->actingAsMfaAdmin(User::factory()->role('admin')->create())->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => 'SOMEONE0001'])->assertStatus(403);
        $this->actingAs(User::factory()->role('organizer')->create())->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => 'SOMEONE0001'])->assertStatus(403);
    }

    // --- Roster export ----------------------------------------------------------

    public function test_the_roster_export_lists_confirmed_then_waiting_and_is_formula_safe(): void
    {
        [$event, , $organizer] = $this->eventWithSession(1);
        $this->actingAs($this->student(['full_name' => '=HYPERLINK("evil")']))->postJson("/api/events/{$event->id}/register");
        $this->actingAs($this->student(['full_name' => 'Waiting Person']))->postJson("/api/events/{$event->id}/register");

        $csv = $this->actingAs($organizer)->get("/api/events/{$event->id}/participants/export")->assertOk()->streamedContent();
        $lines = array_values(array_filter(explode("\n", $csv)));

        $this->assertStringStartsWith('Status,', $lines[0]);
        $this->assertStringStartsWith('Confirmed,', $lines[1]);
        $this->assertStringContainsString("'=HYPERLINK", $lines[1]);
        $this->assertStringStartsWith('"Waiting list",1,', $lines[2]);

        $this->actingAsMfaAdmin(User::factory()->role('admin')->create())->get("/api/events/{$event->id}/participants/export")->assertOk();
        $this->actingAs($this->student())->get("/api/events/{$event->id}/participants/export")->assertStatus(403);
    }

    // --- Ticket reissue ----------------------------------------------------------

    public function test_reissuing_a_ticket_makes_the_old_qr_code_stop_working(): void
    {
        [$event, $session, $organizer] = $this->eventWithSession();
        $student = $this->student();
        $reg = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json();

        $this->actingAs($student)->postJson("/api/registrations/{$reg['id']}/reissue")->assertOk();
        $newToken = EventRegistration::find($reg['id'])->qr_token;
        $this->assertNotSame($reg['qr_token'], $newToken);

        $this->travelTo($session->start_datetime);
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $reg['qr_token'], 'schedule_id' => $session->id,
        ])->assertStatus(422)->assertJsonPath('message', 'QR code not recognised.');
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $newToken, 'schedule_id' => $session->id,
        ])->assertCreated();
    }

    public function test_only_the_ticket_holder_can_reissue_and_only_a_confirmed_seat(): void
    {
        [$event, , $organizer] = $this->eventWithSession(1);
        $holder = $this->student();
        $reg = $this->actingAs($holder)->postJson("/api/events/{$event->id}/register")->json();
        $waiting = $this->student();
        $waitingReg = $this->actingAs($waiting)->postJson("/api/events/{$event->id}/register")->json();

        $this->actingAs($organizer)->postJson("/api/registrations/{$reg['id']}/reissue")->assertStatus(403);
        $this->actingAs($waiting)->postJson("/api/registrations/{$waitingReg['id']}/reissue")->assertStatus(422);
    }
}
