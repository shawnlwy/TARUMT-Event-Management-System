<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Tests: series owners can run every edition.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventSchedule;
use App\Models\EventSeries;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Module 2 groups events into a series. The organizer of an edition runs it,
 * and the series owner oversees every edition (Event::canBeManagedBy), so in
 * Module 4 the owner can do what that edition's organizer can do.
 */
class EventSeriesAccessTest extends TestCase
{
    use RefreshDatabase;

    /** @return array{Event, User, User, User} edition, its organizer, the series owner, a member with a ticket */
    private function editionInSeries(): array
    {
        $owner = User::factory()->role('organizer')->create();
        $series = EventSeries::create(['owner_id' => $owner->id, 'name' => 'Tech Week', 'status' => 'approved']);

        $coOrganizer = User::factory()->role('organizer')->create();
        $edition = Event::factory()->create([
            'organizer_id' => $coOrganizer->id,
            'series_id' => $series->id,
            'max_capacity' => 10,
        ]);
        EventSchedule::create([
            'event_id' => $edition->id, 'session_title' => 'Main',
            'start_datetime' => now()->addHours(2), 'end_datetime' => now()->addHours(4),
        ]);

        $member = User::factory()->role('member')->create();

        return [$edition, $coOrganizer, $owner, $member];
    }

    public function test_the_series_owner_runs_every_edition_like_its_organizer(): void
    {
        [$edition, , $owner, $member] = $this->editionInSeries();
        $ticket = $this->actingAs($member)->postJson("/api/events/{$edition->id}/register")->json('qr_token');

        $this->actingAs($owner)->getJson('/api/organizer/events')
            ->assertOk()->assertJsonPath('0.id', $edition->id);
        $this->actingAs($owner)->getJson("/api/events/{$edition->id}/participants")->assertOk();
        $this->actingAs($owner)->getJson("/api/events/{$edition->id}/attendance-report")->assertOk();
        $this->actingAs($owner)->patchJson("/api/events/{$edition->id}/capacity", ['max_capacity' => 20])->assertOk();

        // Running it, the owner can't also take a seat at it.
        $this->actingAs($owner)->postJson("/api/events/{$edition->id}/register")
            ->assertStatus(422)
            ->assertJsonPath('message', "You're organising this event, so you can't register as an attendee.");

        // Check-in opens around a session, so the clock moves to its start.
        $session = $edition->schedules()->orderBy('start_datetime')->first();
        $this->travelTo($session->start_datetime);
        $this->actingAs($owner)->postJson("/api/events/{$edition->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $ticket, 'schedule_id' => $session->id,
        ])->assertCreated();
    }

    public function test_the_editions_own_organizer_still_runs_it(): void
    {
        [$edition, $coOrganizer] = $this->editionInSeries();

        $this->actingAs($coOrganizer)->getJson('/api/organizer/events')
            ->assertOk()->assertJsonPath('0.id', $edition->id);
        $this->actingAs($coOrganizer)->getJson("/api/events/{$edition->id}/participants")->assertOk();
    }

    public function test_an_organizer_outside_the_series_gets_nothing(): void
    {
        [$edition] = $this->editionInSeries();
        $stranger = User::factory()->role('organizer')->create();

        $this->actingAs($stranger)->getJson('/api/organizer/events')->assertOk()->assertJsonCount(0);
        $this->actingAs($stranger)->getJson("/api/events/{$edition->id}/participants")->assertForbidden();
        $this->actingAs($stranger)->getJson("/api/events/{$edition->id}/attendance-report")->assertForbidden();
        $this->actingAs($stranger)->patchJson("/api/events/{$edition->id}/capacity", ['max_capacity' => 20])->assertForbidden();
    }

    public function test_an_admin_still_only_oversees_series_events(): void
    {
        [$edition] = $this->editionInSeries();
        $admin = User::factory()->role('admin')->create();

        $this->actingAsMfaAdmin($admin)->getJson("/api/events/{$edition->id}/attendance-report")->assertOk();
        $this->actingAsMfaAdmin($admin)->patchJson("/api/events/{$edition->id}/capacity", ['max_capacity' => 20])->assertForbidden();
    }
}
