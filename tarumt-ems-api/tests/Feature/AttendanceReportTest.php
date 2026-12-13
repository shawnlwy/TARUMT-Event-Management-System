<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.8 Attendance Report Generation
 * Purpose:  Tests: attendance report and late arrivals.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventSchedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AttendanceReportTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_the_organizer_or_admin_can_view_the_report(): void
    {
        $event = Event::factory()->create();
        $outsider = User::factory()->role('member')->create();
        $organizer = User::find($event->organizer_id);

        $this->actingAs($outsider)->getJson("/api/events/{$event->id}/attendance-report")->assertStatus(403);
        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance-report")->assertOk();
    }

    public function test_summary_counts_registered_attended_and_no_show(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        $organizer = User::find($event->organizer_id);
        $attendee = User::factory()->role('member')->create();
        $noShow = User::factory()->role('member')->create();

        $attendeeReg = $this->actingAs($attendee)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->json();
        $this->actingAs($noShow)->postJson("/api/events/{$event->id}/register", $this->registrationPayload());

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $attendeeReg['qr_token'],
        ])->assertCreated();

        $response = $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance-report");

        $response->assertOk();
        $response->assertJsonPath('registered_count', 2);
        $response->assertJsonPath('attended_count', 1);
        $response->assertJsonPath('no_show_count', 1);
        $response->assertJsonPath('attendance_rate', 50);
    }

    public function test_csv_export_neutralises_formula_like_names(): void
    {
        $event = Event::factory()->create();
        $organizer = User::find($event->organizer_id);

        // A name starting with '=' would otherwise execute as a formula the
        // moment the exported CSV is opened in Excel/Sheets (CSV/formula
        // injection, CWE-1236) — the export must neutralise it.
        $student = User::factory()->role('member')->create([
            'full_name' => '=HYPERLINK("https://evil.example","click me")',
        ]);
        $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload());

        $response = $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance-report/export");

        $response->assertOk();
        $this->assertStringNotContainsString(
            "\n=HYPERLINK",
            $response->streamedContent(),
        );
        $this->assertStringContainsString("'=HYPERLINK", $response->streamedContent());
    }

    public function test_csv_export_gives_check_in_times_in_campus_time(): void
    {
        $event = Event::factory()->create();
        $organizer = User::find($event->organizer_id);
        $student = User::factory()->role('member')->create();
        $registration = $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->json();

        // 01:00 UTC is 09:00 in Kuala Lumpur.
        \App\Models\AttendanceLog::create([
            'registration_id' => $registration['id'],
            'schedule_id' => null,
            'checked_in_by' => $organizer->id,
            'check_in_method' => 'manual',
            'checked_in_at' => '2026-12-18 01:00:00',
        ]);

        $csv = $this->actingAs($organizer)->get("/api/events/{$event->id}/attendance-report/export")->streamedContent();

        $this->assertStringContainsString('Checked In At (MYT)', $csv);
        $this->assertStringContainsString('2026-12-18 09:00:00', $csv);
    }

    public function test_check_ins_after_the_grace_period_are_marked_late(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        $session = EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Keynote',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $organizer = User::find($event->organizer_id);
        $onTime = User::factory()->role('member')->create(['full_name' => 'Aina On Time', 'faculty' => 'FOCS']);
        $grace = User::factory()->role('member')->create(['full_name' => 'Ben In Grace', 'faculty' => 'FOCS']);
        $late = User::factory()->role('member')->create(['full_name' => 'Chong Late', 'faculty' => 'FOBE']);
        $tickets = [];
        foreach ([$onTime, $grace, $late] as $student) {
            $tickets[$student->id] = $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->json('qr_token');
        }

        $scanAt = function (User $student, $time) use ($event, $organizer, $session, $tickets) {
            $this->travelTo($time);
            $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
                'method' => 'qr_scan', 'qr_token' => $tickets[$student->id], 'schedule_id' => $session->id,
            ])->assertCreated();
        };
        $scanAt($onTime, $session->start_datetime->copy()->subMinutes(10));
        $scanAt($grace, $session->start_datetime->copy()->addMinutes(5));
        $scanAt($late, $session->start_datetime->copy()->addMinutes(25));

        $report = $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance-report")->assertOk();
        $report->assertJsonPath('late_count', 1);
        $report->assertJsonPath('check_in_count', 3);
        $report->assertJsonPath('late_after_minutes', 5);
        $report->assertJsonPath('sessions.0.late_count', 1);
        $minutesLate = collect($report->json('attendees'))->pluck('minutes_late', 'full_name');
        $this->assertNull($minutesLate['Aina On Time']);
        $this->assertNull($minutesLate['Ben In Grace']);
        $this->assertSame(25, $minutesLate['Chong Late']);

        // The check-in records say the same.
        $records = $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance")->assertOk();
        $this->assertSame([25, null, null], collect($records->json())->pluck('minutes_late')->all());

        // And the CSV has a column for it.
        $csv = $this->actingAs($organizer)->get("/api/events/{$event->id}/attendance-report/export")->streamedContent();
        $this->assertStringContainsString('Minutes Late', $csv);
        $this->assertMatchesRegularExpression('/Chong Late.*,25,qr_scan/', $csv);
    }

    public function test_report_breaks_registrations_and_attendance_down_by_faculty(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        $organizer = User::find($event->organizer_id);
        $register = fn (User $u) => $this->actingAs($u)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->json('qr_token');

        $focsCame = User::factory()->role('member')->create(['faculty' => 'FOCS']);
        $token = $register($focsCame);
        $register(User::factory()->role('member')->create(['faculty' => 'FOCS']));
        $register(User::factory()->role('member')->create(['faculty' => 'FOBE']));
        $register(User::factory()->role('member')->create(['faculty' => null]));

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", ['method' => 'qr_scan', 'qr_token' => $token])->assertCreated();

        $faculties = $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance-report")->json('faculties');

        $this->assertSame(['faculty' => 'FOCS', 'registered_count' => 2, 'attended_count' => 1], $faculties[0]);
        $this->assertEqualsCanonicalizing(
            [['faculty' => 'FOBE', 'registered_count' => 1, 'attended_count' => 0], ['faculty' => 'Not stated', 'registered_count' => 1, 'attended_count' => 0]],
            array_slice($faculties, 1),
        );
    }

    public function test_a_correction_recorded_after_the_session_is_not_counted_late(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        $session = EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Keynote',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $organizer = User::find($event->organizer_id);
        $phoneDied = User::factory()->role('member')->create();
        $id = $this->actingAs($phoneDied)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->json('id');

        // The organiser fixes the record that evening.
        $this->travelTo($session->end_datetime->copy()->addHours(6));
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'manual', 'registration_id' => $id, 'schedule_id' => $session->id,
        ])->assertCreated();

        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance-report")
            ->assertOk()
            ->assertJsonPath('attended_count', 1)
            ->assertJsonPath('late_count', 0)
            ->assertJsonPath('attendees.0.minutes_late', null);
        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/attendance")
            ->assertJsonPath('0.minutes_late', null);
    }
}
