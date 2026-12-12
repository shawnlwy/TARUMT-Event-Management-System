<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.2 Registration Management & Cancellation
 *           2.5 Participant & Capacity Management
 * Purpose:  Tests: deadlines, clashes, cancellation policy and capacity rules.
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
 * The registration rules Module 4 enforces on top of the shared
 * event_registrations schema: who may register, timetable clashes, the
 * waiting list, capacity management and the cancellation policy.
 */
class RegistrationRulesTest extends TestCase
{
    use RefreshDatabase;

    private function student(): User
    {
        return User::factory()->role('member')->create();
    }

    private function register(User $user, Event $event, array $body = [])
    {
        return $this->actingAs($user)->postJson("/api/events/{$event->id}/register", $this->registrationPayload($body));
    }

    private function eventStartingIn(int $hours, int $capacity = 5): Event
    {
        $event = Event::factory()->create(['max_capacity' => $capacity, 'registration_deadline' => null]);
        EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Main',
            'start_datetime' => now()->addHours($hours),
            'end_datetime' => now()->addHours($hours + 2),
        ]);

        return $event;
    }

    // --- Who may register ---------------------------------------------------

    public function test_the_client_cannot_choose_its_own_status_queue_position_or_user(): void
    {
        $event = Event::factory()->create(['max_capacity' => 1]);
        $this->register($this->student(), $event);
        $student = $this->student();

        $this->register($student, $event, ['status' => 'registered', 'waitlist_position' => null, 'user_id' => 999])
            ->assertOk()
            ->assertJsonPath('status', 'waitlisted')
            ->assertJsonPath('waitlist_position', 1)
            ->assertJsonPath('user_id', $student->id);
    }

    public function test_an_organizer_cannot_register_for_their_own_event(): void
    {
        $event = Event::factory()->create();

        $this->register(User::find($event->organizer_id), $event)->assertStatus(422);
    }

    public function test_registration_closes_once_the_event_has_started(): void
    {
        $event = $this->eventStartingIn(-1);

        $this->register($this->student(), $event)
            ->assertStatus(422)
            ->assertJsonPath('message', 'This event has already started.');
    }

    public function test_a_timetable_clash_must_be_acknowledged(): void
    {
        $student = $this->student();
        $start = now()->addDays(2)->setTime(10, 0);
        $first = Event::factory()->create(['title' => 'Morning Talk']);
        EventSchedule::create(['event_id' => $first->id, 'session_title' => 'Talk', 'start_datetime' => $start, 'end_datetime' => $start->copy()->addHours(2)]);
        $second = Event::factory()->create();
        EventSchedule::create(['event_id' => $second->id, 'session_title' => 'Workshop', 'start_datetime' => $start->copy()->addHour(), 'end_datetime' => $start->copy()->addHours(3)]);

        $this->register($student, $first)->assertOk();

        $this->actingAs($student)->getJson("/api/events/{$second->id}/registration-preview")
            ->assertJsonPath('clashes.0.other_event_title', 'Morning Talk');
        $this->register($student, $second)->assertJsonValidationErrors('acknowledge_clash');
        $this->register($student, $second, ['acknowledge_clash' => true])->assertOk();
    }

    public function test_preview_tells_the_attendee_whether_they_get_a_seat_or_a_queue_position(): void
    {
        $event = Event::factory()->create(['max_capacity' => 1]);
        $first = $this->student();
        $second = $this->student();

        $this->actingAs($first)->getJson("/api/events/{$event->id}/registration-preview")
            ->assertJsonPath('eligible', true)
            ->assertJsonPath('outcome', 'confirmed')
            ->assertJsonPath('attendee.university_id', $first->university_id);

        $this->register($first, $event);

        $this->actingAs($second)->getJson("/api/events/{$event->id}/registration-preview")
            ->assertJsonPath('outcome', 'waitlisted')
            ->assertJsonPath('projected_position', 1);
        $this->actingAs($first)->getJson("/api/events/{$event->id}/registration-preview")
            ->assertJsonPath('eligible', false);
    }

    public function test_the_organizers_participant_list_never_exposes_qr_tokens(): void
    {
        $event = Event::factory()->create();
        $this->register($this->student(), $event);

        $participants = $this->actingAs(User::find($event->organizer_id))
            ->getJson("/api/events/{$event->id}/participants")->assertOk()->json();

        $this->assertArrayNotHasKey('qr_token', $participants[0]);
    }

    // --- Waiting list ---------------------------------------------------------

    /** One confirmed attendee + $waiting people in the queue for a 1-seat event. */
    private function fullEventWithQueue(int $waiting): array
    {
        $event = Event::factory()->create(['max_capacity' => 1]);
        $holder = $this->student();
        $holderReg = $this->register($holder, $event)->json();
        $queue = [];
        for ($i = 0; $i < $waiting; $i++) {
            $u = $this->student();
            $queue[] = [$u, $this->register($u, $event)->json()];
        }

        return [$event, [$holder, $holderReg], $queue];
    }

    public function test_a_freed_seat_goes_to_the_front_of_the_queue_and_everyone_moves_up(): void
    {
        Notification::fake();
        [, [$holder, $holderReg], $queue] = $this->fullEventWithQueue(3);

        $this->actingAs($holder)->deleteJson("/api/registrations/{$holderReg['id']}")->assertOk();

        $this->assertSame('registered', EventRegistration::find($queue[0][1]['id'])->status);
        $this->assertSame(1, EventRegistration::find($queue[1][1]['id'])->waitlist_position);
        $this->assertSame(2, EventRegistration::find($queue[2][1]['id'])->waitlist_position);
        Notification::assertSentTo($queue[0][0], RegistrationStatusChanged::class, fn ($n) => $n->kind === 'promoted');
    }

    public function test_leaving_the_queue_moves_everyone_behind_up(): void
    {
        [, , $queue] = $this->fullEventWithQueue(3);

        $this->actingAs($queue[0][0])->deleteJson("/api/registrations/{$queue[0][1]['id']}")->assertOk();

        $this->assertSame(1, EventRegistration::find($queue[1][1]['id'])->waitlist_position);
        $this->assertSame(2, EventRegistration::find($queue[2][1]['id'])->waitlist_position);
    }

    public function test_queue_snapshot_shows_my_place_but_nobody_elses_identity(): void
    {
        [, , $queue] = $this->fullEventWithQueue(3);
        [$me, $myReg] = $queue[2];

        $snapshot = $this->actingAs($me)->getJson("/api/registrations/{$myReg['id']}/queue")
            ->assertOk()
            ->assertJsonPath('position', 3)
            ->assertJsonPath('ahead', 2)
            ->assertJsonPath('waiting_count', 3)
            ->json();

        $this->assertStringNotContainsString($queue[0][0]->full_name, json_encode($snapshot));
        $this->actingAs($queue[0][0])->getJson("/api/registrations/{$myReg['id']}/queue")->assertStatus(403);
    }

    public function test_tickets_are_only_issued_for_confirmed_seats(): void
    {
        [, , $queue] = $this->fullEventWithQueue(1);
        [$me, $myReg] = $queue[0];

        $this->actingAs($me)->get("/api/registrations/{$myReg['id']}/qr-code")->assertStatus(422);
    }

    // --- Capacity management --------------------------------------------------

    public function test_raising_capacity_moves_the_queue_into_the_new_seats_in_order(): void
    {
        [$event, , $queue] = $this->fullEventWithQueue(3);

        $this->actingAs(User::find($event->organizer_id))
            ->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 3])
            ->assertOk()
            ->assertJsonPath('seats_left', 0);

        $this->assertSame('registered', EventRegistration::find($queue[0][1]['id'])->status);
        $this->assertSame('registered', EventRegistration::find($queue[1][1]['id'])->status);
        $this->assertSame(1, EventRegistration::find($queue[2][1]['id'])->waitlist_position);
    }

    public function test_capacity_cannot_drop_below_confirmed_seats_and_only_the_organizer_can_change_it(): void
    {
        $event = Event::factory()->create(['max_capacity' => 3]);
        $this->register($this->student(), $event);
        $this->register($this->student(), $event);

        $this->actingAs(User::find($event->organizer_id))
            ->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 1])
            ->assertJsonValidationErrors('max_capacity');
        $this->actingAs($this->student())
            ->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 50])
            ->assertStatus(403);

        $this->assertSame(3, $event->fresh()->max_capacity);
    }

    // --- Cancellation policy ----------------------------------------------------

    public function test_a_confirmed_seat_can_be_cancelled_before_the_cutoff(): void
    {
        $event = $this->eventStartingIn(48);
        $student = $this->student();
        $reg = $this->register($student, $event)->json();

        $this->actingAs($student)->getJson("/api/registrations/{$reg['id']}")
            ->assertJsonPath('cancellation_cutoff_hours', 24);
        $this->actingAs($student)->deleteJson("/api/registrations/{$reg['id']}")->assertOk();
    }

    public function test_inside_the_cutoff_only_the_organiser_can_release_a_seat(): void
    {
        $event = $this->eventStartingIn(10);
        $student = $this->student();
        $reg = $this->register($student, $event)->json();

        $this->actingAs($student)->deleteJson("/api/registrations/{$reg['id']}")->assertStatus(422);
        $this->actingAs(User::find($event->organizer_id))->deleteJson("/api/registrations/{$reg['id']}")->assertOk();
    }

    public function test_the_cutoff_does_not_apply_once_the_event_itself_is_cancelled(): void
    {
        $event = $this->eventStartingIn(10);
        $student = $this->student();
        $reg = $this->register($student, $event)->json();

        $event->update(['status' => 'cancelled', 'cancellation_reason' => 'Speaker unavailable']);

        $this->actingAs($student)->deleteJson("/api/registrations/{$reg['id']}")->assertOk();
    }

    public function test_leaving_the_waiting_list_is_always_allowed(): void
    {
        $event = $this->eventStartingIn(10, 1);
        $this->register($this->student(), $event);
        $waiting = $this->student();
        $reg = $this->register($waiting, $event)->json();

        $this->assertSame('waitlisted', $reg['status']);
        $this->actingAs($waiting)->deleteJson("/api/registrations/{$reg['id']}")->assertOk();
    }

    // --- Organiser's events -----------------------------------------------------

    public function test_an_organiser_sees_only_their_own_events_with_live_numbers(): void
    {
        $mine = Event::factory()->create(['max_capacity' => 5]);
        Event::factory()->create();
        $this->register($this->student(), $mine);

        $this->actingAs(User::find($mine->organizer_id))->getJson('/api/organizer/events')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $mine->id)
            ->assertJsonPath('0.registered_count', 1);
        $this->actingAs($this->student())->getJson('/api/organizer/events')->assertStatus(403);
    }
}
