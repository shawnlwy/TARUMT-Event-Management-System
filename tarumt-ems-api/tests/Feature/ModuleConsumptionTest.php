<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Tests: Module 4 consuming Module 1's member search (walk-ins) and Module 5's ratings (analytics).
 */

namespace Tests\Feature;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class ModuleConsumptionTest extends TestCase
{
    use RefreshDatabase;

    private const MEMBER_SEARCH = 'http://module1.test/api/members/search';

    private const FEEDBACK = 'http://module5.test';

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'integration.member_service.search_url' => self::MEMBER_SEARCH,
            'integration.feedback_service.base_url' => self::FEEDBACK,
            'attendance.opens_before_minutes' => 30,
        ]);
    }

    /** An organiser's event, a session today, and the organiser's own Bearer token. */
    private function event(): array
    {
        $event = Event::factory()->create(['max_capacity' => 10]);
        EventSchedule::create([
            'event_id' => $event->id, 'session_title' => 'Main',
            'start_datetime' => now()->addHours(2), 'end_datetime' => now()->addHours(4),
        ]);
        $organizer = User::find($event->organizer_id);

        return [$event, ['Authorization' => 'Bearer '.$organizer->createToken('desk')->plainTextToken, 'Accept' => 'application/json']];
    }

    /** Module 1 answering the way its MemberSearchController does, echoing the request. */
    private function module1Finds(array $members): void
    {
        Http::fake([self::MEMBER_SEARCH.'*' => fn (HttpRequest $r) => Http::response([
            'request_id' => $r->header('X-Request-ID')[0] ?? null,
            'request_timestamp' => $r->header('X-Request-Timestamp')[0] ?? null,
            'status' => 'success', 'status_code' => 200, 'count' => count($members), 'data' => $members,
        ])]);
    }

    // --- Module 1: member search at the walk-in desk ----------------------------

    public function test_the_walk_in_desk_asks_module1_who_the_id_belongs_to(): void
    {
        [$event, $headers] = $this->event();
        $walkIn = User::factory()->role('member')->create(['university_id' => '24WMR77777', 'faculty' => 'FOCS']);
        $this->module1Finds([['id' => $walkIn->id, 'university_id' => '24WMR77777', 'full_name' => $walkIn->full_name, 'faculty' => 'FOCS']]);

        $this->getJson("/api/events/{$event->id}/walk-ins/lookup?university_id=24WMR77777", $headers)
            ->assertOk()
            ->assertJsonPath('user_id', $walkIn->id)
            ->assertJsonPath('directory', 'module1');

        $this->postJson("/api/events/{$event->id}/walk-ins", ['university_id' => '24WMR77777'], $headers)
            ->assertCreated()
            ->assertJsonPath('directory', 'module1');
        $this->assertDatabaseHas('event_registrations', ['event_id' => $event->id, 'user_id' => $walkIn->id, 'status' => 'registered']);

        // The organiser's own token, a request id and a timestamp, matching on the university ID.
        Http::assertSent(fn (HttpRequest $r) => str_starts_with($r->url(), self::MEMBER_SEARCH)
            && $r['match'] === 'university_id' && $r['search'] === '24WMR77777'
            && str_starts_with($r->header('Authorization')[0] ?? '', 'Bearer ')
            && Str::isUuid($r->header('X-Request-ID')[0] ?? ''));
    }

    public function test_when_module1_finds_no_active_account_the_desk_says_so(): void
    {
        [$event, $headers] = $this->event();
        User::factory()->role('member')->suspended()->create(['university_id' => '24WMR00001']);
        $this->module1Finds([]); // Module 1 leaves out suspended accounts

        $this->getJson("/api/events/{$event->id}/walk-ins/lookup?university_id=24WMR00001", $headers)
            ->assertStatus(422)
            ->assertJsonPath('directory', 'module1')
            ->assertJsonPath('message', 'No active TAR UMT member or organiser account has that ID.');
    }

    public function test_the_desk_keeps_working_when_module1_is_down_or_answers_badly(): void
    {
        [$event, $headers] = $this->event();
        $walkIn = User::factory()->role('member')->create(['university_id' => '24WMR55555']);

        Http::fake([self::MEMBER_SEARCH.'*' => fn () => throw new ConnectionException('refused')]);
        $this->getJson("/api/events/{$event->id}/walk-ins/lookup?university_id=24WMR55555", $headers)
            ->assertOk()->assertJsonPath('user_id', $walkIn->id)->assertJsonPath('directory', 'local');

        // An answer that doesn't echo this request's id is not trusted.
        Http::fake([self::MEMBER_SEARCH.'*' => Http::response(['request_id' => 'someone-else', 'status' => 'success', 'data' => []])]);
        $this->getJson("/api/events/{$event->id}/walk-ins/lookup?university_id=24WMR55555", $headers)
            ->assertOk()->assertJsonPath('directory', 'local');
    }

    public function test_an_answer_for_a_different_id_is_not_taken(): void
    {
        [$event, $headers] = $this->event();
        $other = User::factory()->role('member')->create(['university_id' => '24WMR11111']);
        $this->module1Finds([['id' => $other->id, 'university_id' => '24WMR11111']]);

        $this->getJson("/api/events/{$event->id}/walk-ins/lookup?university_id=24WMR22222", $headers)
            ->assertStatus(422)->assertJsonPath('directory', 'module1');
    }

    // --- Module 3's venue names (venue_id / venue_name) --------------------------

    public function test_the_reminder_email_names_the_booked_venue(): void
    {
        [$event] = $this->event();
        $venue = \App\Models\Venue::create(['venue_name' => 'DK A Lab 3', 'venue_type' => 'Lab', 'max_capacity' => 40]);
        \App\Models\VenueBooking::create([
            'event_id' => $event->id, 'venue_id' => $venue->venue_id, 'requested_by' => $event->organizer_id,
            'status' => 'approved', 'start_datetime' => now()->addHours(2), 'end_datetime' => now()->addHours(4),
        ]);
        $member = User::factory()->role('member')->create();
        $reg = EventRegistration::create(['event_id' => $event->id, 'user_id' => $member->id, 'status' => 'registered', 'qr_token' => Str::random(64), 'registered_at' => now()]);

        $mail = (new \App\Notifications\EventReminder($event->schedules()->first(), $reg->id, 24))->toMail($member);

        $this->assertContains('Where: DK A Lab 3', $mail->introLines);
    }

    // --- Module 5: ratings on the analytics dashboard ----------------------------

    public function test_analytics_shows_module5_ratings_for_ended_events_only(): void
    {
        $organizer = User::factory()->role('organizer')->create();
        $ended = Event::factory()->create(['organizer_id' => $organizer->id, 'status' => 'completed', 'requires_registration' => true]);
        $s = EventSchedule::create(['event_id' => $ended->id, 'session_title' => 'Main', 'start_datetime' => now()->subDays(2), 'end_datetime' => now()->subDays(2)->addHours(2)]);
        $ended2 = Event::factory()->create(['organizer_id' => $organizer->id, 'status' => 'completed', 'requires_registration' => true]);
        EventSchedule::create(['event_id' => $ended2->id, 'session_title' => 'Main', 'start_datetime' => now()->subDay(), 'end_datetime' => now()->subDay()->addHours(2)]);
        $upcoming = Event::factory()->create(['organizer_id' => $organizer->id, 'requires_registration' => true]);
        EventSchedule::create(['event_id' => $upcoming->id, 'session_title' => 'Main', 'start_datetime' => now()->addDays(3), 'end_datetime' => now()->addDays(3)->addHours(2)]);
        $reg = EventRegistration::create(['event_id' => $ended->id, 'user_id' => User::factory()->role('member')->create()->id, 'status' => 'registered', 'qr_token' => Str::random(64), 'registered_at' => now()->subDays(3)]);
        AttendanceLog::create(['registration_id' => $reg->id, 'schedule_id' => $s->id, 'checked_in_by' => $organizer->id, 'check_in_method' => 'manual', 'checked_in_at' => $s->start_datetime]);

        Http::fake([
            self::FEEDBACK."/api/webservices/events/{$ended->id}/rating-summary" => Http::response(['status' => 'success', 'data' => [
                'has_feedback_form' => true, 'form_id' => 1, 'is_open' => true, 'average_rating' => 4.5, 'total_responses' => 2,
            ]]),
            self::FEEDBACK."/api/webservices/events/{$ended2->id}/rating-summary" => Http::response(['status' => 'success', 'data' => [
                'has_feedback_form' => true, 'form_id' => 2, 'is_open' => false, 'average_rating' => 3.0, 'total_responses' => 1,
            ]]),
        ]);

        $body = $this->actingAs($organizer)->getJson('/api/registration/analytics')->assertOk()->json();
        $byId = collect($body['events'])->keyBy('id');

        $this->assertEquals(4.5, $byId[$ended->id]['rating']);
        $this->assertSame(2, $byId[$ended->id]['rating_responses']);
        $this->assertEquals(3.0, $byId[$ended2->id]['rating']);
        $this->assertNull($byId[$upcoming->id]['rating']);
        $this->assertEquals(4.0, $body['average_rating']); // (4.5×2 + 3×1) / 3
        $this->assertSame(3, $body['rating_responses']);
        // An event still to come is never asked about.
        Http::assertNotSent(fn (HttpRequest $r) => str_contains($r->url(), "/events/{$upcoming->id}/"));

        $csv = $this->actingAs($organizer)->get('/api/registration/analytics/export')->streamedContent();
        $this->assertStringContainsString('"Average rating",Ratings', $csv);
    }

    public function test_analytics_still_loads_without_ratings_when_module5_is_down(): void
    {
        $organizer = User::factory()->role('organizer')->create();
        $ended = Event::factory()->create(['organizer_id' => $organizer->id, 'status' => 'completed', 'requires_registration' => true]);
        EventSchedule::create(['event_id' => $ended->id, 'session_title' => 'Main', 'start_datetime' => now()->subDays(2), 'end_datetime' => now()->subDays(2)->addHours(2)]);
        Http::fake(fn () => throw new ConnectionException('refused'));

        $this->actingAs($organizer)->getJson('/api/registration/analytics')
            ->assertOk()
            ->assertJsonPath('events.0.rating', null)
            ->assertJsonPath('average_rating', null);
    }
}
