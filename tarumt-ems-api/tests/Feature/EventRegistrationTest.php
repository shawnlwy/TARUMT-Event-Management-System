<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EventRegistrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_student_can_register_for_an_event_with_capacity(): void
    {
        $student = User::factory()->role('student')->create();
        $event = Event::factory()->create(['max_capacity' => 2]);

        $response = $this->actingAs($student)->postJson("/api/events/{$event->id}/register");

        $response->assertOk();
        $response->assertJsonPath('status', 'registered');
        $this->assertDatabaseHas('event_registrations', [
            'event_id' => $event->id,
            'user_id' => $student->id,
            'status' => 'registered',
        ]);
    }

    public function test_registering_twice_is_rejected(): void
    {
        $student = User::factory()->role('student')->create();
        $event = Event::factory()->create(['max_capacity' => 5]);

        $this->actingAs($student)->postJson("/api/events/{$event->id}/register")->assertOk();
        $response = $this->actingAs($student)->postJson("/api/events/{$event->id}/register");

        $response->assertStatus(422);
        $this->assertSame(1, EventRegistration::where('event_id', $event->id)->count());
    }

    public function test_registrant_is_waitlisted_once_event_is_full(): void
    {
        $event = Event::factory()->create(['max_capacity' => 1]);

        $first = User::factory()->role('student')->create();
        $second = User::factory()->role('student')->create();

        $this->actingAs($first)->postJson("/api/events/{$event->id}/register")
            ->assertJsonPath('status', 'registered');

        $this->actingAs($second)->postJson("/api/events/{$event->id}/register")
            ->assertJsonPath('status', 'waitlisted')
            ->assertJsonPath('waitlist_position', 1);
    }

    public function test_cancelling_a_confirmed_seat_promotes_the_next_waitlisted_registrant(): void
    {
        $event = Event::factory()->create(['max_capacity' => 1]);

        $first = User::factory()->role('student')->create();
        $second = User::factory()->role('student')->create();

        $firstRegistration = $this->actingAs($first)
            ->postJson("/api/events/{$event->id}/register")
            ->json();

        $this->actingAs($second)->postJson("/api/events/{$event->id}/register");

        $this->actingAs($first)->deleteJson("/api/registrations/{$firstRegistration['id']}")->assertOk();

        $this->assertDatabaseHas('event_registrations', [
            'event_id' => $event->id,
            'user_id' => $second->id,
            'status' => 'registered',
            'waitlist_position' => null,
        ]);
    }

    public function test_a_student_cannot_cancel_another_students_registration(): void
    {
        $owner = User::factory()->role('student')->create();
        $intruder = User::factory()->role('student')->create();
        $event = Event::factory()->create();

        $registration = $this->actingAs($owner)
            ->postJson("/api/events/{$event->id}/register")
            ->json();

        $this->actingAs($intruder)
            ->deleteJson("/api/registrations/{$registration['id']}")
            ->assertStatus(403);
    }

    public function test_events_can_be_browsed_without_logging_in(): void
    {
        Event::factory()->create(['title' => 'Public Demo Event']);

        $response = $this->getJson('/api/events');

        $response->assertOk();
        $response->assertJsonFragment(['title' => 'Public Demo Event']);
    }

    public function test_event_listing_reports_the_current_users_registration_status(): void
    {
        $student = User::factory()->role('student')->create();
        $event = Event::factory()->create();

        $this->actingAs($student)->postJson("/api/events/{$event->id}/register");

        $response = $this->actingAs($student)->getJson('/api/events');

        $response->assertOk();
        $this->assertSame('registered', collect($response->json())->firstWhere('id', $event->id)['my_status']);
    }

    public function test_registering_still_requires_authentication(): void
    {
        $event = Event::factory()->create();

        $this->postJson("/api/events/{$event->id}/register")->assertStatus(401);
    }

    public function test_only_the_organizer_or_admin_can_list_participants(): void
    {
        $event = Event::factory()->create();
        $outsider = User::factory()->role('student')->create();
        $organizer = User::find($event->organizer_id);

        $this->actingAs($outsider)->getJson("/api/events/{$event->id}/participants")->assertStatus(403);
        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/participants")->assertOk();
    }
}
