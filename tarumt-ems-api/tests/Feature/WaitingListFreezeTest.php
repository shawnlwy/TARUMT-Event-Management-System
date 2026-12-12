<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.3 Waiting List Management
 * Purpose:  Tests: waiting list freeze 24 hours before the event.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\User;
use App\Notifications\RegistrationStatusChanged;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * The waiting list freezes 24 hours before the event — the same moment
 * attendees lose the right to cancel themselves. After that nobody is handed
 * a seat they couldn't give back; free seats are given out at the door.
 */
class WaitingListFreezeTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['attendance.opens_before_minutes' => 30]);
        Notification::fake();
    }

    /** One seat, $first holds it, $second waits. @return array{Event, EventSchedule, User, User, User} */
    private function fullEvent(int $startsInHours): array
    {
        $event = Event::factory()->create(['max_capacity' => 1]);
        $session = EventSchedule::create([
            'event_id' => $event->id, 'session_title' => 'Main',
            'start_datetime' => now()->addHours($startsInHours), 'end_datetime' => now()->addHours($startsInHours + 2),
        ]);
        $first = User::factory()->role('member')->create();
        $second = User::factory()->role('member')->create();
        $this->actingAs($first)->postJson("/api/events/{$event->id}/register")->assertJsonPath('status', 'registered');
        $this->actingAs($second)->postJson("/api/events/{$event->id}/register")->assertJsonPath('status', 'waitlisted');

        return [$event, $session, User::find($event->organizer_id), $first, $second];
    }

    private function registrationOf(Event $event, User $user): EventRegistration
    {
        return EventRegistration::where('event_id', $event->id)->where('user_id', $user->id)->first();
    }

    public function test_before_the_freeze_a_freed_seat_still_goes_to_the_queue(): void
    {
        [$event, , $organizer, $first, $second] = $this->fullEvent(72);

        $this->actingAs($organizer)->deleteJson("/api/registrations/{$this->registrationOf($event, $first)->id}")->assertOk();

        $this->assertSame('registered', $this->registrationOf($event, $second)->status);
        Notification::assertSentTo($second, RegistrationStatusChanged::class, fn ($n) => $n->kind === 'promoted');
    }

    public function test_inside_24_hours_nobody_is_moved_into_a_seat_automatically(): void
    {
        [$event, , $organizer, $first, $second] = $this->fullEvent(10);

        $this->actingAs($organizer)->deleteJson("/api/registrations/{$this->registrationOf($event, $first)->id}")->assertOk();
        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 5])->assertOk();

        $waiting = $this->registrationOf($event, $second);
        $this->assertSame('waitlisted', $waiting->status);
        $this->assertSame(1, $waiting->waitlist_position);
        Notification::assertNotSentTo($second, RegistrationStatusChanged::class, fn ($n) => $n->kind === 'promoted');

        $this->actingAs($second)->getJson("/api/registrations/{$waiting->id}/queue")
            ->assertJsonPath('queue_frozen', true)
            ->assertJsonPath('seats_left', 5);
    }

    public function test_at_the_door_someone_from_the_frozen_list_who_turns_up_gets_the_free_seat(): void
    {
        [$event, $session, $organizer, $first, $second] = $this->fullEvent(10);
        $third = User::factory()->role('member')->create();
        $this->actingAs($third)->postJson("/api/events/{$event->id}/register")->assertJsonPath('waitlist_position', 2);
        $this->actingAs($organizer)->deleteJson("/api/registrations/{$this->registrationOf($event, $first)->id}");

        $this->travelTo($session->start_datetime);
        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/walk-ins/lookup?university_id={$third->university_id}")
            ->assertJsonPath('current_status', 'waitlisted')
            ->assertJsonPath('queue_frozen', true);

        // #2 turned up, #1 didn't: the seat goes to who is at the door.
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => $third->university_id, 'check_in' => true, 'schedule_id' => $session->id])
            ->assertCreated()
            ->assertJsonPath('checked_in', true);

        $this->assertSame('registered', $this->registrationOf($event, $third)->status);
        $this->assertSame(1, $this->registrationOf($event, $second)->waitlist_position);

        // The event is full again: nobody else gets in.
        $walkIn = User::factory()->role('member')->create();
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => $walkIn->university_id])->assertStatus(422);
    }

    public function test_at_the_door_a_walk_in_can_take_a_free_seat_even_with_people_still_waiting(): void
    {
        [$event, $session, $organizer, $first] = $this->fullEvent(10);
        $this->actingAs($organizer)->deleteJson("/api/registrations/{$this->registrationOf($event, $first)->id}");
        $walkIn = User::factory()->role('member')->create();

        $this->travelTo($session->start_datetime);
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => $walkIn->university_id])->assertCreated();
    }

    public function test_before_the_freeze_the_queue_still_comes_before_walk_ins(): void
    {
        [$event, , $organizer, , $second] = $this->fullEvent(72);
        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 3]);
        $this->assertSame('registered', $this->registrationOf($event, $second)->status);

        $late = User::factory()->role('member')->create();
        $this->actingAs($late)->postJson("/api/events/{$event->id}/register")->assertJsonPath('status', 'registered');
        $waiter = User::factory()->role('member')->create();
        $this->actingAs($waiter)->postJson("/api/events/{$event->id}/register")->assertJsonPath('status', 'waitlisted');

        // The waiting list moves by itself, so a waiting person can't be "added at the door".
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => $waiter->university_id])->assertStatus(422);
    }
}
