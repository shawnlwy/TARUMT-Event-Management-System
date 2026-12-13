<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.2 Registration Management & Cancellation
 *           2.3 Waiting List Management
 * Purpose:  Tests: registration, waiting list and cancellation.
 */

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
        $student = User::factory()->role('member')->create();
        $event = Event::factory()->create(['max_capacity' => 2]);

        $response = $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload());

        $response->assertOk();
        $response->assertJsonPath('status', 'registered');
        $this->assertDatabaseHas('event_registrations', [
            'event_id' => $event->id,
            'user_id' => $student->id,
            'status' => 'registered',
        ]);
    }

    public function test_the_event_page_returns_uploaded_pictures(): void
    {
        $event = Event::factory()->create(['status' => 'published']);
        $data = 'data:image/png;base64,iVBORw0KGgo=';
        foreach (['banner', 'gallery'] as $type) {
            $event->images()->create(['type' => $type, 'image_data' => $data, 'mime_type' => 'image/png', 'file_size' => 8]);
        }

        // Pages that don't show pictures don't download them.
        $this->getJson("/api/registration/events/{$event->id}")
            ->assertOk()
            ->assertJsonMissingPath('banner_images')
            ->assertJsonMissingPath('gallery_images');

        // While the event is still on, visitors get the cover but not the photographs.
        $this->getJson("/api/registration/events/{$event->id}?pictures=1")
            ->assertOk()
            ->assertJsonPath('banner_images.0.image_data', $data)
            ->assertJsonCount(0, 'gallery_images');

        $organizer = User::find($event->organizer_id);
        $this->actingAs($organizer)->getJson("/api/registration/events/{$event->id}?pictures=1")
            ->assertJsonPath('gallery_images.0.image_data', $data);

        // Once completed, someone who registered sees the photographs too.
        $member = User::factory()->role('member')->create();
        EventRegistration::create(['event_id' => $event->id, 'user_id' => $member->id, 'qr_token' => str_repeat('a', 64), 'status' => 'registered']);
        $event->update(['status' => 'completed']);
        $this->actingAs($member)->getJson("/api/registration/events/{$event->id}?pictures=1")
            ->assertJsonPath('gallery_images.0.image_data', $data);
    }

    public function test_registering_twice_is_rejected(): void
    {
        $student = User::factory()->role('member')->create();
        $event = Event::factory()->create(['max_capacity' => 5]);

        $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->assertOk();
        $response = $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload());

        $response->assertStatus(422);
        $this->assertSame(1, EventRegistration::where('event_id', $event->id)->count());
    }

    public function test_registrant_is_waitlisted_once_event_is_full(): void
    {
        $event = Event::factory()->create(['max_capacity' => 1]);

        $first = User::factory()->role('member')->create();
        $second = User::factory()->role('member')->create();

        $this->actingAs($first)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->assertJsonPath('status', 'registered');

        $this->actingAs($second)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->assertJsonPath('status', 'waitlisted')
            ->assertJsonPath('waitlist_position', 1);
    }

    public function test_cancelling_a_confirmed_seat_promotes_the_next_waitlisted_registrant(): void
    {
        $event = Event::factory()->create(['max_capacity' => 1]);

        $first = User::factory()->role('member')->create();
        $second = User::factory()->role('member')->create();

        $firstRegistration = $this->actingAs($first)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();

        $this->actingAs($second)->postJson("/api/events/{$event->id}/register", $this->registrationPayload());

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
        $owner = User::factory()->role('member')->create();
        $intruder = User::factory()->role('member')->create();
        $event = Event::factory()->create();

        $registration = $this->actingAs($owner)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();

        $this->actingAs($intruder)
            ->deleteJson("/api/registrations/{$registration['id']}")
            ->assertStatus(403);
    }

    public function test_the_organizer_can_remove_a_participant_from_their_own_event(): void
    {
        $event = Event::factory()->create(['max_capacity' => 1]);
        $organizer = User::find($event->organizer_id);
        $student = User::factory()->role('member')->create();
        $waitlisted = User::factory()->role('member')->create();

        $registration = $this->actingAs($student)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();
        $this->actingAs($waitlisted)->postJson("/api/events/{$event->id}/register", $this->registrationPayload());

        // The organizer removing a no-show/duplicate participant should
        // behave just like a self-cancel — including promoting the next
        // waitlisted registrant into the freed seat.
        $this->actingAs($organizer)
            ->deleteJson("/api/registrations/{$registration['id']}")
            ->assertOk();

        $this->assertDatabaseHas('event_registrations', [
            'event_id' => $event->id,
            'user_id' => $waitlisted->id,
            'status' => 'registered',
        ]);
    }

    public function test_an_unrelated_organizer_cannot_remove_a_participant_from_someone_elses_event(): void
    {
        $event = Event::factory()->create();
        $otherOrganizer = User::factory()->role('organizer')->create();
        $student = User::factory()->role('member')->create();

        $registration = $this->actingAs($student)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();

        $this->actingAs($otherOrganizer)
            ->deleteJson("/api/registrations/{$registration['id']}")
            ->assertStatus(403);
    }

    public function test_events_can_be_browsed_without_logging_in(): void
    {
        Event::factory()->create(['title' => 'Public Demo Event']);

        $response = $this->getJson('/api/registration/events');

        $response->assertOk();
        $response->assertJsonFragment(['title' => 'Public Demo Event']);
    }

    public function test_event_listing_reports_the_current_users_registration_status(): void
    {
        $student = User::factory()->role('member')->create();
        $event = Event::factory()->create();

        $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload());

        $response = $this->actingAs($student)->getJson('/api/registration/events');

        $response->assertOk();
        $this->assertSame('registered', collect($response->json())->firstWhere('id', $event->id)['my_status']);
    }

    public function test_registering_still_requires_authentication(): void
    {
        $event = Event::factory()->create();

        $this->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->assertStatus(401);
    }

    public function test_only_the_organizer_or_admin_can_list_participants(): void
    {
        $event = Event::factory()->create();
        $outsider = User::factory()->role('member')->create();
        $organizer = User::find($event->organizer_id);

        $this->actingAs($outsider)->getJson("/api/events/{$event->id}/participants")->assertStatus(403);
        $this->actingAs($organizer)->getJson("/api/events/{$event->id}/participants")->assertOk();
    }

    public function test_a_draft_event_is_not_publicly_viewable(): void
    {
        $event = Event::factory()->create(['status' => 'draft']);
        $outsider = User::factory()->role('member')->create();

        $this->getJson("/api/registration/events/{$event->id}")->assertStatus(404);
        $this->actingAs($outsider)->getJson("/api/registration/events/{$event->id}")->assertStatus(404);
    }

    public function test_the_organizer_can_still_view_their_own_draft_event(): void
    {
        $event = Event::factory()->create(['status' => 'draft']);
        $organizer = User::find($event->organizer_id);

        $this->actingAs($organizer)->getJson("/api/registration/events/{$event->id}")->assertOk();
    }

    public function test_a_registrant_can_still_view_an_event_pulled_back_to_draft(): void
    {
        $event = Event::factory()->create();
        $student = User::factory()->role('member')->create();

        $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->assertOk();

        $event->update(['status' => 'draft']);

        $this->actingAs($student)->getJson("/api/registration/events/{$event->id}")->assertOk();
    }

    public function test_a_registration_that_has_already_checked_in_cannot_be_cancelled(): void
    {
        $event = Event::factory()->create();
        $organizer = User::find($event->organizer_id);
        $student = User::factory()->role('member')->create();

        $registration = $this->actingAs($student)
            ->postJson("/api/events/{$event->id}/register", $this->registrationPayload())
            ->json();

        $this->actingAs($organizer)->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan',
            'qr_token' => $registration['qr_token'],
        ])->assertCreated();

        // Attendance is a fact that already happened — cancelling now would
        // erase a real check-in from the record and free a seat that was
        // actually used.
        $this->actingAs($student)->deleteJson("/api/registrations/{$registration['id']}")->assertStatus(422);
        $this->actingAs($organizer)->deleteJson("/api/registrations/{$registration['id']}")->assertStatus(422);

        $this->assertDatabaseHas('event_registrations', ['id' => $registration['id'], 'status' => 'registered']);
    }
}
