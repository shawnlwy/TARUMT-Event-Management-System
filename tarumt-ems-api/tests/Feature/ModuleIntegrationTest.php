<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Tests: exposed services and the Module 3 venue client.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventSchedule;
use App\Models\FeedbackForm;
use App\Models\FeedbackSubmission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Module-to-module web services: what Module 4 exposes to the other modules,
 * and how it consumes Module 3 (Venue Booking).
 */
class ModuleIntegrationTest extends TestCase
{
    use RefreshDatabase;

    private const KEY_MODULE5 = 'module5-test-key-0123456789abcdefghijklmnop';

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'integration.inbound_keys' => ['module5' => self::KEY_MODULE5, 'module2' => 'short'],
            'integration.venue_service.base_url' => 'http://venue.test',
            'integration.venue_service.key' => 'key-module3-gave-module4-0123456789abcdef',
            'attendance.opens_before_minutes' => 30,
        ]);
    }

    private function service(): array
    {
        return ['X-Service-Key' => self::KEY_MODULE5, 'Accept' => 'application/json'];
    }

    /** An event with one session, one attendee who checked in, one who didn't. */
    private function eventWithAttendance(): array
    {
        $event = Event::factory()->create(['max_capacity' => 10]);
        $session = EventSchedule::create([
            'event_id' => $event->id, 'session_title' => 'Main',
            'start_datetime' => now()->addHours(2), 'end_datetime' => now()->addHours(4),
        ]);
        $came = User::factory()->role('member')->create();
        $absent = User::factory()->role('member')->create();
        $reg = $this->actingAs($came)->postJson("/api/events/{$event->id}/register")->json();
        $this->actingAs($absent)->postJson("/api/events/{$event->id}/register");

        $this->travelTo($session->start_datetime);
        $this->actingAs(User::find($event->organizer_id))->postJson("/api/events/{$event->id}/check-in", [
            'method' => 'qr_scan', 'qr_token' => $reg['qr_token'], 'schedule_id' => $session->id,
        ])->assertCreated();

        return [$event, $came, $absent];
    }

    // --- Exposure: other modules calling Module 4 ------------------------

    public function test_other_modules_must_present_a_valid_service_key(): void
    {
        $event = Event::factory()->create();
        $user = User::factory()->create();
        $url = "/api/integration/v1/events/{$event->id}/attendance/{$user->id}";

        $this->getJson($url)->assertStatus(401);
        $this->getJson($url, ['X-Service-Key' => 'wrong-key-wrong-key-wrong-key-wrong-key'])->assertStatus(401);
        // A configured-but-too-short key is treated as misconfiguration, not accepted.
        $this->getJson($url, ['X-Service-Key' => 'short'])->assertStatus(401);
        // A signed-in person is not a module.
        $this->actingAs(User::factory()->role('admin')->create())->getJson($url)->assertStatus(401);

        $this->getJson($url, $this->service())->assertOk();
    }

    public function test_every_integration_answer_carries_status_timestamp_and_request_id(): void
    {
        [$event, $came] = $this->eventWithAttendance();
        $id = (string) \Illuminate\Support\Str::uuid();
        $headers = $this->service() + ['X-Request-ID' => $id];
        $time = '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/';

        foreach (["events/{$event->id}/attendance/{$came->id}", "events/{$event->id}/summary",
            "events/{$event->id}/attendees", "users/{$came->id}/attendance"] as $path) {
            $response = $this->getJson("/api/integration/v1/{$path}", $headers)
                ->assertOk()
                ->assertHeader('X-Request-ID', $id)
                ->assertJsonPath('status', 'S')
                ->assertJsonPath('requestID', $id);
            $this->assertMatchesRegularExpression($time, $response->json('timeStamp'));
        }

        // A caller that sends no id still gets its answer, with a new one.
        $generated = $this->getJson("/api/integration/v1/events/{$event->id}/summary", $this->service())
            ->assertOk()->json('requestID');
        $this->assertTrue(\Illuminate\Support\Str::isUuid($generated));

        // Failures use the same envelope.
        $this->getJson("/api/integration/v1/events/{$event->id}/summary", ['X-Request-ID' => $id])
            ->assertStatus(401)
            ->assertJsonPath('status', 'F')
            ->assertJsonPath('requestID', $id)
            ->assertJsonStructure(['timeStamp', 'message']);
        foreach (['events/999999/summary', 'users/999999/attendance'] as $path) {
            $this->getJson("/api/integration/v1/{$path}", $headers)
                ->assertNotFound()
                ->assertJsonPath('status', 'F')
                ->assertJsonPath('requestID', $id)
                ->assertJsonStructure(['timeStamp', 'message']);
        }
    }

    public function test_module5_can_ask_whether_someone_attended(): void
    {
        [$event, $came, $absent] = $this->eventWithAttendance();
        $stranger = User::factory()->create();

        $this->getJson("/api/integration/v1/events/{$event->id}/attendance/{$came->id}", $this->service())
            ->assertOk()
            ->assertJsonStructure(['status', 'timeStamp', 'requestID'])
            ->assertJsonPath('status', 'S')
            ->assertJsonPath('event_id', $event->id)
            ->assertJsonPath('user_id', $came->id)
            ->assertJsonPath('registration_status', 'registered')
            ->assertJsonPath('attended', true)
            ->assertJsonPath('sessions_attended', 1)
            ->assertJsonPath('session_count', 1)
            ->assertJsonCount(9); // the envelope's three fields and these six, nothing else
        $this->getJson("/api/integration/v1/events/{$event->id}/attendance/{$absent->id}", $this->service())
            ->assertJsonPath('attended', false);
        $this->getJson("/api/integration/v1/events/{$event->id}/attendance/{$stranger->id}", $this->service())
            ->assertJsonPath('registration_status', 'not_registered')
            ->assertJsonPath('attended', false);
    }

    public function test_the_event_summary_gives_numbers_not_people(): void
    {
        [$event] = $this->eventWithAttendance();

        $summary = $this->getJson("/api/integration/v1/events/{$event->id}/summary", $this->service())
            ->assertOk()
            ->assertJsonPath('registered', 2)
            ->assertJsonPath('attended', 1)
            ->assertJsonPath('attendance_rate', 50)
            ->json();

        $this->assertStringNotContainsString('@', json_encode($summary)); // no emails or other personal data
    }

    public function test_a_persons_attendance_history_lists_only_events_they_attended(): void
    {
        [$event, $came, $absent] = $this->eventWithAttendance();

        $this->getJson("/api/integration/v1/users/{$came->id}/attendance", $this->service())
            ->assertOk()
            ->assertJsonCount(1, 'events_attended')
            ->assertJsonPath('events_attended.0.event_id', $event->id);
        $this->getJson("/api/integration/v1/users/{$absent->id}/attendance", $this->service())
            ->assertJsonCount(0, 'events_attended');
    }

    public function test_module5_can_list_who_attended_to_invite_them_to_give_feedback(): void
    {
        [$event, $came] = $this->eventWithAttendance();

        $body = $this->getJson("/api/integration/v1/events/{$event->id}/attendees", $this->service())
            ->assertOk()
            ->assertJsonPath('event_ended', false)
            ->assertJsonPath('session_count', 1)
            ->assertJsonPath('status', 'S')
            ->assertJsonPath('event_id', $event->id)
            ->assertJsonPath('attendees', [['user_id' => $came->id, 'sessions_attended' => 1]])
            ->assertJsonCount(7) // the envelope's three fields and these four, nothing else
            ->json();

        $this->assertStringNotContainsString('@', json_encode($body)); // ids, not contact details
        $this->travel(3)->hours();
        $this->getJson("/api/integration/v1/events/{$event->id}/attendees", $this->service())->assertJsonPath('event_ended', true);
        $this->getJson("/api/integration/v1/events/{$event->id}/attendees")->assertStatus(401);
    }

    public function test_the_ticket_offers_feedback_once_module5_opens_it_to_those_who_came(): void
    {
        [$event, $came, $absent] = $this->eventWithAttendance();
        $cameReg = $came->registrations()->first();
        $absentReg = $absent->registrations()->first();

        config(['integration.feedback_service.base_url' => 'https://feedback.test']);
        $url = "https://feedback.test/api/webservices/events/{$event->id}/rating-summary";
        $summary = ['has_feedback_form' => false];
        $status = 200;
        Http::fake([$url => function () use (&$summary, &$status) {
            return Http::response(['data' => $summary], $status);
        }]);

        // No form from Module 5 yet: nothing to show.
        $this->actingAs($came)->getJson("/api/registrations/{$cameReg->id}")->assertJsonPath('feedback', null);

        $form = FeedbackForm::create(['event_id' => $event->id, 'title' => 'How was it?', 'is_open' => true]);
        $summary = ['has_feedback_form' => true, 'form_id' => $form->id, 'is_open' => true, 'closes_at' => null];

        // A form exists, but the event is still on.
        $this->actingAs($came)->getJson("/api/registrations/{$cameReg->id}")
            ->assertJsonPath('feedback.available', false)
            ->assertJsonPath('feedback.submitted', false);

        $this->travel(3)->hours(); // over
        $this->actingAs($came)->getJson("/api/registrations/{$cameReg->id}")
            ->assertJsonPath('feedback.available', true)
            ->assertJsonCount(1, 'event.schedules'); // the rest of the ticket is still all there
        $this->actingAs($came)->getJson('/api/my/registrations')->assertJsonPath('0.feedback.available', true);
        // Didn't come: not asked.
        $this->actingAs($absent)->getJson("/api/registrations/{$absentReg->id}")->assertJsonPath('feedback', null);

        FeedbackSubmission::create(['form_id' => $form->id, 'user_id' => $came->id, 'overall_rating' => 5]);
        $this->actingAs($came)->getJson("/api/registrations/{$cameReg->id}")->assertJsonPath('feedback.submitted', true);

        $summary['is_open'] = false;
        $this->actingAs($came)->getJson("/api/registrations/{$cameReg->id}")->assertJsonPath('feedback.available', false);

        $status = 503;
        $this->actingAs($came)->getJson("/api/registrations/{$cameReg->id}")
            ->assertOk()
            ->assertJsonPath('feedback', null);
    }

    // --- Consumption: Module 4 calling Module 3 ----------------------------

    public function test_seats_cannot_exceed_the_venue_module3_reports(): void
    {
        Http::fake(['venue.test/*' => Http::response(['event_id' => 1, 'venue' => ['id' => 3, 'name' => 'DK A', 'capacity' => 120]])]);
        $event = Event::factory()->create(['max_capacity' => 50]);
        $organizer = User::find($event->organizer_id);

        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 200])
            ->assertStatus(422)
            ->assertJsonPath('message', "DK A holds 120 people, so the event can't have more than 120 seats.");
        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 0])
            ->assertStatus(422);
        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 120])
            ->assertOk()
            ->assertJsonPath('venue_check.status', 'found');

        Http::assertSent(fn ($request) => $request->hasHeader('X-Service-Key', 'key-module3-gave-module4-0123456789abcdef')
            && str_ends_with($request->url(), "/api/integration/v1/events/{$event->id}/venue"));
    }

    public function test_an_event_without_a_booked_venue_is_not_limited_by_one(): void
    {
        Http::fake(['venue.test/*' => Http::response(['message' => 'No venue booked'], 404)]);
        $event = Event::factory()->create();

        $this->actingAs(User::find($event->organizer_id))
            ->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 500])
            ->assertOk()
            ->assertJsonPath('venue_check.status', 'no_venue');
    }

    public function test_module4_keeps_working_when_module3_is_down_or_answers_badly(): void
    {
        $event = Event::factory()->create();
        $organizer = User::find($event->organizer_id);

        Http::fake(['venue.test/*' => fn () => throw new ConnectionException('connection refused')]);
        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 30])
            ->assertOk()
            ->assertJsonPath('venue_check.status', 'unavailable');

        Http::fake(['venue.test/*' => Http::response('<html>oops</html>', 500)]);
        $this->actingAs($organizer)->patchJson("/api/events/{$event->id}/capacity", ['max_capacity' => 40])
            ->assertOk()
            ->assertJsonPath('venue_check.status', 'unavailable');
    }
}
