<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Tests: behaviour for draft, cancelled and ended events.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\User;
use App\Notifications\RegistrationStatusChanged;
use Illuminate\Foundation\Testing\RefreshDatabase;
use App\Services\Registration\RegistrationService;
use Illuminate\Notifications\Events\NotificationSending;
use Illuminate\Notifications\Events\NotificationSent;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event as Events;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * What happens to registrations and check-in as an event moves through its
 * life — published, running, finished, cancelled — plus who may see what.
 */
class EventLifecycleRulesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['attendance.opens_before_minutes' => 30]); // the real rule, not a local demo override
    }

    private function student(): User
    {
        return User::factory()->role('member')->create();
    }

    private function sessionFor(Event $event, int $startsInHours, int $lengthHours = 2): EventSchedule
    {
        return EventSchedule::create([
            'event_id' => $event->id,
            'session_title' => 'Main',
            'start_datetime' => now()->addHours($startsInHours),
            'end_datetime' => now()->addHours($startsInHours + $lengthHours),
        ]);
    }

    public function test_a_cancelled_event_takes_no_check_ins(): void
    {
        $event = Event::factory()->create();
        $session = $this->sessionFor($event, 2);
        $registration = $this->actingAs($this->student())->postJson("/api/events/{$event->id}/register")->json();
        $event->update(['status' => 'cancelled']);
        $this->travelTo($session->start_datetime);

        $this->actingAs(User::find($event->organizer_id))->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'manual', 'registration_id' => $registration['id'], 'schedule_id' => $session->id,
        ])->assertStatus(422)->assertJsonPath('message', 'This event has been cancelled, so no one can be checked in.');
    }

    public function test_a_waitlisted_ticket_is_explained_in_plain_words_at_the_door(): void
    {
        $event = Event::factory()->create(['max_capacity' => 1]);
        $session = $this->sessionFor($event, 2);
        $this->actingAs($this->student())->postJson("/api/events/{$event->id}/register");
        $waiting = $this->actingAs($this->student())->postJson("/api/events/{$event->id}/register")->json();
        $this->travelTo($session->start_datetime);

        $this->actingAs(User::find($event->organizer_id))->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $waiting['qr_token'], 'schedule_id' => $session->id,
        ])->assertStatus(422)->assertJsonPath('message', "This person is on the waiting list (#1) and doesn't have a seat yet.");
    }

    public function test_once_the_event_ended_the_participant_list_is_final(): void
    {
        Notification::fake();
        $event = Event::factory()->create(['max_capacity' => 1]);
        $session = $this->sessionFor($event, 48);
        $holder = $this->actingAs($this->student())->postJson("/api/events/{$event->id}/register")->json();
        $waitingUser = $this->student();
        $waiting = $this->actingAs($waitingUser)->postJson("/api/events/{$event->id}/register")->json();

        // A no-show can't be removed afterwards to lift the attendance rate.
        $this->travelTo($session->end_datetime->copy()->addHour());
        $this->actingAs(User::find($event->organizer_id))->deleteJson("/api/registrations/{$holder['id']}")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This event has ended, so its participant list is final and no one can be removed.');

        $this->assertSame('registered', EventRegistration::find($holder['id'])->status);
        $this->assertSame('waitlisted', EventRegistration::find($waiting['id'])->status);
        Notification::assertNotSentTo($waitingUser, RegistrationStatusChanged::class, fn ($n) => $n->kind === 'promoted');
    }

    public function test_seats_cannot_be_changed_once_the_event_is_over(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        $session = $this->sessionFor($event, 1);
        $this->travelTo($session->end_datetime->copy()->addMinute());

        $this->actingAs(User::find($event->organizer_id))
            ->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 10])
            ->assertJsonValidationErrors('max_capacity');
    }

    public function test_an_unpublished_events_sessions_are_not_public(): void
    {
        $event = Event::factory()->create(['status' => 'draft']);
        $this->sessionFor($event, 24);

        $this->getJson("/api/events/{$event->id}/schedules")->assertNotFound();
        $this->actingAs($this->student(), 'sanctum')->getJson("/api/events/{$event->id}/schedules")->assertNotFound();
        $this->actingAs(User::find($event->organizer_id), 'sanctum')->getJson("/api/events/{$event->id}/schedules")->assertOk();
    }

    public function test_only_the_attendee_ever_receives_their_ticket_token(): void
    {
        $event = Event::factory()->create();
        $student = $this->student();
        $registration = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json();

        $this->actingAs($student)->getJson("/api/registrations/{$registration['id']}")
            ->assertJsonPath('qr_token', $registration['qr_token']);
        $adminView = $this->actingAsMfaAdmin(User::factory()->role('admin')->create())
            ->getJson("/api/registrations/{$registration['id']}")->assertOk()->json();

        $this->assertArrayNotHasKey('qr_token', $adminView);
    }

    public function test_cancelling_your_own_registration_sends_a_confirmation(): void
    {
        Notification::fake();
        $event = Event::factory()->create();
        $student = $this->student();
        $registration = $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->json();

        $this->actingAs($student)->deleteJson("/api/registrations/{$registration['id']}")->assertOk();

        Notification::assertSentTo($student, RegistrationStatusChanged::class, fn ($n) => $n->kind === 'cancelled');
    }

    public function test_the_event_list_says_when_an_event_has_ended(): void
    {
        $event = Event::factory()->create();
        $session = $this->sessionFor($event, 1);
        $this->travelTo($session->end_datetime->copy()->addHour());

        $this->getJson("/api/registration/events/{$event->id}")->assertJsonPath('registration_state', 'ended');
    }

    public function test_an_event_with_no_seat_limit_from_module2_lets_everyone_in(): void
    {
        // Module 2 stores "no limit" as a null capacity.
        $event = Event::factory()->create(['max_capacity' => null]);

        foreach (range(1, 3) as $i) {
            $this->actingAs(User::factory()->role('member')->create())
                ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
                ->assertOk()->assertJsonPath('status', 'registered');
        }

        $this->getJson("/api/registration/events/{$event->id}")->assertOk()->assertJsonPath('seats_left', null);
    }

    public function test_an_event_that_needs_no_registration_takes_none(): void
    {
        $event = Event::factory()->create(['requires_registration' => false]);
        $organizer = User::find($event->organizer_id);
        $member = User::factory()->role('member')->create();

        $this->actingAs($member)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->assertStatus(422)
            ->assertJsonPath('message', "This event doesn't take registrations. Just turn up on the day.");
        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => $member->university_id])
            ->assertStatus(422);
        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 10])
            ->assertStatus(422);

        $this->getJson("/api/registration/events/{$event->id}")->assertOk()->assertJsonPath('requires_registration', false)
            ->assertJsonPath('registration_state', 'not_needed');
    }

    public function test_when_module2_cancels_an_event_everyone_holding_a_place_is_emailed(): void
    {
        Notification::fake();
        $event = Event::factory()->create(['max_capacity' => 1]);
        $seated = User::factory()->role('member')->create();
        $waiting = User::factory()->role('member')->create();
        $leftEarlier = User::factory()->role('member')->create();

        $this->actingAs($seated)->postJson("/api/events/{$event->id}/register")->assertOk();
        $this->actingAs($waiting)->postJson("/api/events/{$event->id}/register")->assertJsonPath('status', 'waitlisted');
        $earlier = $this->actingAs($leftEarlier)->postJson("/api/events/{$event->id}/register")->json('id');
        $this->actingAs($leftEarlier)->deleteJson("/api/registrations/{$earlier}");
        Notification::fake(); // only what the cancellation sends from here

        // Editing anything else is not a cancellation.
        $event->update(['title' => 'Renamed']);
        Notification::assertNothingSent();

        // What Module 2's cancel endpoint does to the event.
        $event->update(['status' => 'cancelled', 'cancellation_reason' => 'The speaker is unwell.']);

        foreach ([$seated, $waiting] as $person) {
            Notification::assertSentTo($person, RegistrationStatusChanged::class, fn ($n) => $n->kind === 'event_cancelled');
        }
        Notification::assertNotSentTo($leftEarlier, RegistrationStatusChanged::class);

        // The email gives the reason.
        $mail = (new RegistrationStatusChanged(
            EventRegistration::where('user_id', $seated->id)->value('id'), 'event_cancelled',
        ))->toMail($seated);
        $this->assertStringContainsString('The speaker is unwell.', implode(' ', $mail->introLines));
    }

    public function test_my_events_counts_check_ins_of_confirmed_seats_only(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        $organizer = User::find($event->organizer_id);
        foreach (range(1, 2) as $i) {
            $id = $this->actingAs(User::factory()->role('member')->create())->postJson("/api/events/{$event->id}/register")->json('id');
            \App\Models\AttendanceLog::create([
                'registration_id' => $id, 'schedule_id' => null,
                'checked_in_by' => $organizer->id, 'check_in_method' => 'manual', 'checked_in_at' => now(),
            ]);
        }
        // A stray check-in left on a row that is no longer a confirmed seat.
        EventRegistration::where('event_id', $event->id)->orderBy('id')->first()->update(['status' => 'waitlisted', 'waitlist_position' => 1]);

        $this->actingAs($organizer)->getJson('/api/organizer/events')
            ->assertJsonPath('0.registered_count', 1)
            ->assertJsonPath('0.checked_in_count', 1);
    }

    public function test_one_failed_cancellation_email_does_not_fail_module2_or_the_others(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        $unlucky = $this->student();
        $others = [$this->student(), $this->student()];
        foreach ([$unlucky, ...$others] as $person) {
            app(RegistrationService::class)->register($event, $person);
        }

        $told = [];
        Events::listen(NotificationSending::class, function (NotificationSending $e) use ($unlucky) {
            if ($e->notifiable->id === $unlucky->id) {
                throw new \RuntimeException('SMTP is down');
            }
        });
        Events::listen(NotificationSent::class, function (NotificationSent $e) use (&$told) {
            $told[] = $e->notifiable->id;
        });

        // Module 2's cancel goes through without an error...
        $event->update(['status' => 'cancelled', 'cancellation_reason' => 'Hall flooded.']);

        $this->assertSame('cancelled', $event->fresh()->status);
        // ...and everyone else is still told.
        $this->assertEqualsCanonicalizing(collect($others)->pluck('id')->all(), array_unique($told));
    }

    public function test_no_one_is_told_about_a_cancellation_that_was_rolled_back(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        app(RegistrationService::class)->register($event, $this->student());
        Notification::fake();

        try {
            DB::transaction(function () use ($event) {
                $event->update(['status' => 'cancelled']);
                throw new \RuntimeException('something later in the request failed');
            });
        } catch (\RuntimeException) {
        }

        $this->assertSame('published', $event->fresh()->status);
        Notification::assertNothingSent();
    }

    public function test_public_event_pages_recognise_a_bearer_token_from_module1_login(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        $member = $this->student();
        $registration = app(RegistrationService::class)->register($event, $member);
        $draft = Event::factory()->create(['status' => 'draft']);
        $organizer = User::find($draft->organizer_id);
        // Each call is a fresh request: forget whoever the guards resolved last time.
        $bearer = function (User $u) {
            $this->app['auth']->forgetGuards();

            return ['Authorization' => 'Bearer '.$u->createToken('test')->plainTextToken];
        };

        $this->getJson("/api/registration/events/{$event->id}", $bearer($member))
            ->assertOk()
            ->assertJsonPath('my_registration.id', $registration->id);
        $this->getJson('/api/registration/events', $bearer($member))
            ->assertOk()
            ->assertJsonPath('0.my_registration_id', $registration->id);

        // The organizer still reaches their own unpublished event and is known as its organizer.
        $this->getJson("/api/registration/events/{$draft->id}", $bearer($organizer))
            ->assertOk()
            ->assertJsonPath('is_organizer', true);
        $this->getJson("/api/events/{$draft->id}/schedules", $bearer($organizer))->assertOk();

        // Without a token it stays hidden.
        $this->app['auth']->forgetGuards();
        $this->getJson("/api/registration/events/{$draft->id}")->assertNotFound();
    }

    public function test_door_count_for_a_one_session_event_needs_no_session_id(): void
    {
        $event = Event::factory()->create(['max_capacity' => 5]);
        $session = $this->sessionFor($event, 1);
        $organizer = User::find($event->organizer_id);
        $ticket = $this->actingAs($this->student())->postJson("/api/events/{$event->id}/register")->json('qr_token');
        $this->travelTo($session->start_datetime);

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", ['method' => 'qr_scan', 'qr_token' => $ticket])
            ->assertCreated();

        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/check-in-stats")
            ->assertOk()
            ->assertJson(['registered' => 1, 'checked_in' => 1]);
    }
}
