<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.4 QR Code Ticket Generation
 * Purpose:  Tests: calendar (.ics) export.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventSchedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * "Add to calendar" (.ics export) — a registered student should be able to
 * drop their session(s) straight into their own calendar app instead of
 * having to remember to come back and check the website.
 */
class CalendarExportTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_registrant_can_download_their_own_calendar_file(): void
    {
        $event = Event::factory()->create(['title' => 'Sample Workshop']);
        EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Full Session',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $student = User::factory()->role('member')->create();

        $registration = $this->actingAs($student)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();

        $response = $this->actingAs($student)
            ->get("/api/registrations/{$registration['id']}/calendar.ics");

        $response->assertOk();
        $response->assertHeader('Content-Type', 'text/calendar; charset=utf-8');
        $response->assertSee('BEGIN:VCALENDAR', false);
        $response->assertSee('SUMMARY:Sample Workshop', false);
    }

    public function test_a_multi_session_event_exports_one_calendar_entry_per_session(): void
    {
        $event = Event::factory()->create(['title' => 'Bootcamp']);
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
        $student = User::factory()->role('member')->create();

        $registration = $this->actingAs($student)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();

        $response = $this->actingAs($student)
            ->get("/api/registrations/{$registration['id']}/calendar.ics");

        $response->assertOk();
        $this->assertSame(2, substr_count($response->getContent(), 'BEGIN:VEVENT'));
        $response->assertSee('SUMMARY:Bootcamp: Morning', false);
        $response->assertSee('SUMMARY:Bootcamp: Afternoon', false);
    }

    public function test_a_different_student_cannot_download_someone_elses_calendar_file(): void
    {
        $event = Event::factory()->create();
        EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Full Session',
            'start_datetime' => now()->addDay()->setTime(9, 0),
            'end_datetime' => now()->addDay()->setTime(12, 0),
        ]);
        $owner = User::factory()->role('member')->create();
        $intruder = User::factory()->role('member')->create();

        $registration = $this->actingAs($owner)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();

        $this->actingAs($intruder)
            ->get("/api/registrations/{$registration['id']}/calendar.ics")
            ->assertStatus(403);
    }

    public function test_an_event_with_no_scheduled_session_cannot_be_exported(): void
    {
        $event = Event::factory()->create();
        $student = User::factory()->role('member')->create();

        $registration = $this->actingAs($student)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();

        $this->actingAs($student)
            ->get("/api/registrations/{$registration['id']}/calendar.ics")
            ->assertStatus(422);
    }
}
