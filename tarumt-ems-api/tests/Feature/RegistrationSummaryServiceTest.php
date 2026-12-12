<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Tests: registration summary service for Module 1.
 */

namespace Tests\Feature;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The registration summary Module 4 serves to Module 1 (Account Management).
 * The requests here are built the way Module 1's
 * EventRegistrationSummaryService sends them, and the responses are checked
 * against everything that client checks before it accepts an answer.
 */
class RegistrationSummaryServiceTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/integration/v1/me/registration-summary';

    /** Headers exactly as Module 1 sends them: the user's own token, a request id and a timestamp. */
    private function asModule1(User $user, ?string $requestId = null, ?string $timestamp = null): array
    {
        $this->app['auth']->forgetGuards();

        return [
            'Authorization' => 'Bearer '.$user->createToken('module1-login')->plainTextToken,
            'Accept' => 'application/json',
            'X-Request-ID' => $requestId ?? (string) Str::uuid(),
            'X-Request-Timestamp' => $timestamp ?? now()->toIso8601String(),
        ];
    }

    /** Module 1's own acceptance checks (EventRegistrationSummaryService::getSummary). */
    private function assertModule1Accepts(array $body, string $requestId): void
    {
        $this->assertSame($requestId, $body['request_id'] ?? null);
        $this->assertSame('success', $body['status'] ?? null);
        $this->assertSame(200, $body['status_code'] ?? null);
        $this->assertIsString($body['response_timestamp'] ?? null);
        $this->assertIsArray($body['data'] ?? null);
        foreach (['total_registered', 'total_attended', 'upcoming_events', 'cancelled_registrations'] as $field) {
            $this->assertIsInt($body['data'][$field] ?? null, $field);
            $this->assertGreaterThanOrEqual(0, $body['data'][$field], $field);
        }
    }

    private function eventWithSession(string $status, int $startsInHours): array
    {
        $event = Event::factory()->create(['status' => $status, 'max_capacity' => 10]);
        $session = EventSchedule::create([
            'event_id' => $event->id, 'session_title' => 'Main',
            'start_datetime' => now()->addHours($startsInHours),
            'end_datetime' => now()->addHours($startsInHours + 2),
        ]);

        return [$event, $session];
    }

    private function registration(User $user, Event $event, string $status): EventRegistration
    {
        return EventRegistration::create([
            'event_id' => $event->id, 'user_id' => $user->id, 'status' => $status,
            'qr_token' => Str::random(64), 'registered_at' => now()->subDay(),
            'waitlist_position' => $status === 'waitlisted' ? 1 : null,
            'cancelled_at' => $status === 'cancelled' ? now() : null,
        ]);
    }

    public function test_module1_accepts_the_answer_for_a_member_with_no_registrations(): void
    {
        $user = User::factory()->role('member')->create();
        $requestId = (string) Str::uuid();

        $response = $this->getJson(self::URL, $this->asModule1($user, $requestId))
            ->assertOk()
            ->assertHeader('X-Request-ID', $requestId);

        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertModule1Accepts($response->json(), $requestId);
        $this->assertSame(
            ['total_registered' => 0, 'total_attended' => 0, 'upcoming_events' => 0, 'cancelled_registrations' => 0],
            $response->json('data'),
        );
    }

    public function test_the_four_figures_follow_module4s_registration_rules(): void
    {
        $user = User::factory()->role('member')->create();

        [$upcoming] = $this->eventWithSession('published', 48);           // registered, still to come
        [$past, $pastSession] = $this->eventWithSession('published', -6); // registered and attended
        [$called] = $this->eventWithSession('cancelled', 24);             // Module 2 cancelled it
        [$dropped] = $this->eventWithSession('published', 72);            // they cancelled
        [$queued] = $this->eventWithSession('published', 96);             // still on the waiting list

        $this->registration($user, $upcoming, 'registered');
        $attended = $this->registration($user, $past, 'registered');
        $this->registration($user, $called, 'registered');
        $this->registration($user, $dropped, 'cancelled');
        $this->registration($user, $queued, 'waitlisted');
        AttendanceLog::create([
            'registration_id' => $attended->id, 'schedule_id' => $pastSession->id,
            'checked_in_by' => $past->organizer_id, 'check_in_method' => 'qr_scan',
            'checked_in_at' => $pastSession->start_datetime,
        ]);

        // Someone else's registrations never show up in this person's figures.
        $this->registration(User::factory()->role('member')->create(), $upcoming, 'registered');

        $requestId = (string) Str::uuid();
        $body = $this->getJson(self::URL, $this->asModule1($user, $requestId))->assertOk()->json();

        $this->assertModule1Accepts($body, $requestId);
        $this->assertSame([
            'total_registered' => 2,        // upcoming + past; not the cancelled event, not the waitlist
            'total_attended' => 1,
            'upcoming_events' => 1,
            'cancelled_registrations' => 1,
        ], $body['data']);
        $this->assertStringNotContainsString('@', json_encode($body)); // counts only, no personal data
    }

    public function test_it_needs_the_users_own_login_and_an_active_account(): void
    {
        $this->getJson(self::URL)->assertUnauthorized();
        $this->getJson(self::URL, ['Authorization' => 'Bearer not-a-real-token', 'Accept' => 'application/json'])
            ->assertUnauthorized();

        $suspended = User::factory()->role('member')->suspended()->create();
        $this->getJson(self::URL, $this->asModule1($suspended))->assertForbidden();
    }

    public function test_a_replayed_request_with_an_old_timestamp_is_refused(): void
    {
        $user = User::factory()->role('member')->create();
        $requestId = (string) Str::uuid();

        $this->getJson(self::URL, $this->asModule1($user, $requestId, now()->subMinutes(10)->toIso8601String()))
            ->assertStatus(400)
            ->assertJsonPath('request_id', $requestId)
            ->assertJsonPath('status', 'error')
            ->assertJsonPath('status_code', 400)
            ->assertJsonMissingPath('data');

        $this->getJson(self::URL, $this->asModule1($user, null, 'not-a-time'))->assertStatus(400);
    }

    public function test_an_unsafe_request_id_is_not_echoed_back(): void
    {
        $user = User::factory()->role('member')->create();

        $body = $this->getJson(self::URL, $this->asModule1($user, '<script>alert(1)</script>'))->assertOk()->json();

        $this->assertTrue(Str::isUuid($body['request_id']));
    }
}
