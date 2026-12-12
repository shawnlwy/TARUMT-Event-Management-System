<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 * Purpose:  Tests: QR and manual check-in rules.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AttendanceCheckInTest extends TestCase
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

    public function test_organizer_can_check_in_a_participant_via_qr_scan(): void
    {
        $event = Event::factory()->create();
        $organizer = User::find($event->organizer_id);
        [, $registration] = $this->registerStudent($event);

        $response = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $registration['qr_token'],
        ]);

        $response->assertCreated();
        $this->assertDatabaseHas('attendance_logs', [
            'registration_id' => $registration['id'],
            'check_in_method' => 'qr_scan',
        ]);
    }

    public function test_organizer_can_check_in_a_participant_manually(): void
    {
        $event = Event::factory()->create();
        $organizer = User::find($event->organizer_id);
        [, $registration] = $this->registerStudent($event);

        $response = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'manual',
            'registration_id' => $registration['id'],
        ]);

        $response->assertCreated();
        $this->assertDatabaseHas('attendance_logs', [
            'registration_id' => $registration['id'],
            'check_in_method' => 'manual',
        ]);
    }

    public function test_duplicate_check_in_is_rejected(): void
    {
        $event = Event::factory()->create();
        $organizer = User::find($event->organizer_id);
        [, $registration] = $this->registerStudent($event);

        $payload = ['method' => 'qr_scan', 'qr_token' => $registration['qr_token']];

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", $payload)->assertCreated();
        $response = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", $payload);

        $response->assertStatus(422);
        $this->assertSame(1, \App\Models\AttendanceLog::where('registration_id', $registration['id'])->count());
    }

    public function test_forged_or_unknown_qr_token_is_rejected(): void
    {
        $event = Event::factory()->create();
        $organizer = User::find($event->organizer_id);

        $response = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => Str::random(64),
        ]);

        $response->assertStatus(422);
    }

    public function test_waitlisted_registration_cannot_be_checked_in(): void
    {
        $event = Event::factory()->create(['max_capacity' => 1]);
        $organizer = User::find($event->organizer_id);

        [, $confirmed] = $this->registerStudent($event);
        [, $waitlisted] = $this->registerStudent($event);
        $this->assertSame('waitlisted', $waitlisted['status']);

        $response = $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $waitlisted['qr_token'],
        ]);

        $response->assertStatus(422);
    }

    public function test_a_random_student_cannot_check_in_other_participants(): void
    {
        $event = Event::factory()->create();
        $outsider = User::factory()->role('member')->create();
        [, $registration] = $this->registerStudent($event);

        $response = $this->actingAs($outsider)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $registration['qr_token'],
        ]);

        $response->assertStatus(403);
    }
}
