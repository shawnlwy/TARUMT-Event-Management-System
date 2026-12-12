<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.9 Reminders & Event Analytics
 * Purpose:  Tests: calendar view data, reminders and analytics.
 */

namespace Tests\Feature;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventReminderLog;
use App\Models\EventSchedule;
use App\Models\User;
use App\Notifications\EventReminder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\Events\NotificationSending;
use Illuminate\Support\Facades\Event as Events;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Interactive Event Calendar, Upcoming Event Reminder and Event Analytics
 * Dashboard.
 */
class CalendarReminderAnalyticsTest extends TestCase
{
    use RefreshDatabase;

    /** An event with one 2-hour session starting $startsInHours from now. */
    private function event(User $organizer, int $startsInHours, string $status = 'published'): array
    {
        $event = Event::factory()->create([
            'organizer_id' => $organizer->id, 'status' => $status, 'requires_registration' => true, 'max_capacity' => 50,
        ]);
        $session = EventSchedule::create([
            'event_id' => $event->id, 'session_title' => 'Main',
            'start_datetime' => now()->addHours($startsInHours),
            'end_datetime' => now()->addHours($startsInHours + 2),
        ]);

        return [$event, $session];
    }

    private function registration(Event $event, User $user, string $status = 'registered'): EventRegistration
    {
        return EventRegistration::create([
            'event_id' => $event->id, 'user_id' => $user->id, 'status' => $status,
            'qr_token' => Str::random(64), 'registered_at' => now()->subDay(),
            'waitlist_position' => $status === 'waitlisted' ? 1 : null,
            'cancelled_at' => $status === 'cancelled' ? now() : null,
        ]);
    }

    private function checkIn(EventRegistration $registration, EventSchedule $session): void
    {
        AttendanceLog::create([
            'registration_id' => $registration->id, 'schedule_id' => $session->id,
            'checked_in_by' => $registration->event->organizer_id, 'check_in_method' => 'manual',
            'checked_in_at' => $session->start_datetime,
        ]);
    }

    // --- Interactive Event Calendar --------------------------------------

    public function test_the_event_list_gives_every_session_for_the_calendar(): void
    {
        $organizer = User::factory()->role('organizer')->create();
        [$event, $first] = $this->event($organizer, 48);
        $second = EventSchedule::create([
            'event_id' => $event->id, 'session_title' => 'Day 2',
            'start_datetime' => now()->addHours(72), 'end_datetime' => now()->addHours(74),
        ]);
        [$draft] = $this->event($organizer, 48, 'draft');

        $this->getJson('/api/registration/events')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.calendar_sessions.0.id', $first->id)
            ->assertJsonPath('0.calendar_sessions.1.id', $second->id)
            ->assertJsonPath('0.calendar_sessions.1.session_title', 'Day 2')
            ->assertJsonMissing(['title' => $draft->title]);
    }

    // --- Upcoming Event Reminder ------------------------------------------

    public function test_reminders_go_only_to_people_holding_a_seat_and_never_twice(): void
    {
        Notification::fake();
        $organizer = User::factory()->role('organizer')->create();
        [$event] = $this->event($organizer, 12);
        $seated = User::factory()->role('member')->create();
        $queued = User::factory()->role('member')->create();
        $cancelled = User::factory()->role('member')->create();
        $suspended = User::factory()->role('member')->suspended()->create();
        $this->registration($event, $seated);
        $this->registration($event, $queued, 'waitlisted');
        $this->registration($event, $cancelled, 'cancelled');
        $this->registration($event, $suspended);

        [$calledOff] = $this->event($organizer, 12, 'cancelled');   // Module 2 cancelled it
        $this->registration($calledOff, $other = User::factory()->role('member')->create());
        [$later] = $this->event($organizer, 30);                    // not within 24 hours yet
        $this->registration($later, $tooEarly = User::factory()->role('member')->create());

        $this->artisan('events:send-reminders')->assertSuccessful();
        $this->artisan('events:send-reminders')->assertSuccessful(); // the next minute's run

        Notification::assertSentToTimes($seated, EventReminder::class, 1);
        Notification::assertNotSentTo([$queued, $cancelled, $suspended, $other, $tooEarly], EventReminder::class);
        $this->assertDatabaseCount('event_reminder_logs', 1);
        $this->assertDatabaseHas('event_reminder_logs', ['hours_before' => 24, 'status' => 'sent']);
    }

    public function test_a_24_hour_and_a_1_hour_reminder_and_fresh_ones_after_a_time_change(): void
    {
        Notification::fake();
        $this->freezeTime();
        $organizer = User::factory()->role('organizer')->create();
        [$event, $session] = $this->event($organizer, 2);
        $this->registration($event, $member = User::factory()->role('member')->create());

        $this->artisan('events:send-reminders')->assertSuccessful();      // 2 h away: the 24-hour one
        $this->travel(70)->minutes();
        $this->artisan('events:send-reminders')->assertSuccessful();      // 50 min away: the 1-hour one
        $session->update(['start_datetime' => now()->addHours(10), 'end_datetime' => now()->addHours(11)]);
        $this->artisan('events:send-reminders')->assertSuccessful();      // moved: a new 24-hour one

        Notification::assertSentToTimes($member, EventReminder::class, 3);
        $this->assertSame([24, 1, 24], EventReminderLog::orderBy('id')->pluck('hours_before')->all());
    }

    public function test_a_failed_reminder_is_retried_after_five_minutes(): void
    {
        $this->freezeTime();
        [$event] = $this->event(User::factory()->role('organizer')->create(), 5);
        $this->registration($event, User::factory()->role('member')->create());

        // The mail server is down for the first attempt only.
        $down = true;
        Events::listen(NotificationSending::class, function () use (&$down) {
            if ($down) {
                throw new \RuntimeException('Mail server unavailable');
            }
        });
        $this->artisan('events:send-reminders')->assertFailed();
        $this->assertDatabaseHas('event_reminder_logs', ['status' => 'failed', 'attempts' => 1]);

        $down = false;
        $this->artisan('events:send-reminders')->assertSuccessful();      // too soon: left alone
        $this->assertDatabaseHas('event_reminder_logs', ['status' => 'failed', 'attempts' => 1]);

        $this->travel(6)->minutes();
        $this->artisan('events:send-reminders')->assertSuccessful();
        $this->assertDatabaseHas('event_reminder_logs', ['status' => 'sent', 'attempts' => 2]);
    }

    public function test_the_reminder_says_today_or_tomorrow_by_the_campus_date_and_links_to_the_web_app(): void
    {
        Notification::fake();
        // 00:30 on 13 Dec in Malaysia (16:30 UTC on the 12th).
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-12-12 16:30:00', 'UTC'));
        $organizer = User::factory()->role('organizer')->create();
        [$today] = $this->event($organizer, 14);    // 2:30 pm on the 13th
        [$tomorrow] = $this->event($organizer, 23);
        $tomorrow->schedules()->update([
            'start_datetime' => \Illuminate\Support\Carbon::parse('2026-12-13 16:00:00', 'UTC'), // midnight starting the 14th
            'end_datetime' => \Illuminate\Support\Carbon::parse('2026-12-13 18:00:00', 'UTC'),
        ]);
        $member = User::factory()->role('member')->create();
        $this->registration($today, $member);
        $this->registration($tomorrow, $member);

        $this->artisan('events:send-reminders')->assertSuccessful();

        $subjects = [];
        Notification::assertSentTo($member, EventReminder::class, function (EventReminder $n) use ($member, &$subjects) {
            $mail = $n->toMail($member);
            $subjects[] = $mail->subject;
            $this->assertStringStartsWith(config('attendance.frontend_url').'/my/registrations/', $mail->actionUrl);

            return true;
        });
        sort($subjects);
        $this->assertSame(["Today: {$today->title}", "Tomorrow: {$tomorrow->title}"], $subjects);
        $this->assertSame('http://localhost:5173', config('attendance.frontend_url'));
    }

    public function test_a_dry_run_sends_and_records_nothing(): void
    {
        Notification::fake();
        [$event] = $this->event(User::factory()->role('organizer')->create(), 5);
        $this->registration($event, User::factory()->role('member')->create());

        $this->artisan('events:send-reminders --dry-run')->expectsOutputToContain('Due now: 1')->assertSuccessful();

        Notification::assertNothingSent();
        $this->assertDatabaseCount('event_reminder_logs', 0);
    }

    // --- Event Analytics Dashboard ----------------------------------------

    public function test_analytics_cover_my_events_and_rates_use_ended_events_only(): void
    {
        $organizer = User::factory()->role('organizer')->create();
        [$past, $pastSession] = $this->event($organizer, -6);
        [$future] = $this->event($organizer, 30);
        [$someoneElses] = $this->event(User::factory()->role('organizer')->create(), -6);

        $came = $this->registration($past, User::factory()->role('member')->create());
        $this->checkIn($came, $pastSession);
        $this->registration($past, User::factory()->role('member')->create());          // a no-show
        $this->registration($future, User::factory()->role('member')->create());        // not ended: not a no-show
        $this->registration($someoneElses, User::factory()->role('member')->create());

        $this->actingAs($organizer)->getJson('/api/registration/analytics')
            ->assertOk()
            ->assertJsonPath('total_events', 2)
            ->assertJsonPath('registered', 3)
            ->assertJsonPath('completed_registrations', 2)
            ->assertJsonPath('attended', 1)
            ->assertJsonPath('no_show', 1)
            ->assertJsonPath('attendance_rate', 50)
            ->assertJsonPath('no_show_rate', 50)
            ->assertJsonPath("events.1.no_show", null);

        // The by-category bars: ended seats and who came, the future seat kept apart.
        $groups = collect($this->getJson('/api/registration/analytics')->json('categories'));
        $this->assertSame(2, $groups->sum('ended_registered'));
        $this->assertSame(1, $groups->sum('attended'));
        $this->assertSame(1, $groups->sum('upcoming_registered'));

        $this->get('/api/registration/analytics/export')->assertOk()->assertDownload('event-analytics.csv');

        $this->actingAs(User::factory()->role('admin')->create())->getJson('/api/registration/analytics')
            ->assertOk()->assertJsonPath('total_events', 3);
        $this->actingAs(User::factory()->role('member')->create())->getJson('/api/registration/analytics')
            ->assertForbidden();
    }

    public function test_analytics_can_be_narrowed_to_dates(): void
    {
        $organizer = User::factory()->role('organizer')->create();
        [$soon] = $this->event($organizer, 24);
        $this->event($organizer, 24 * 40);
        $day = $soon->schedules()->first()->start_datetime->timezone('Asia/Kuala_Lumpur')->format('Y-m-d');

        $this->actingAs($organizer)->getJson("/api/registration/analytics?from={$day}&to={$day}")
            ->assertOk()->assertJsonPath('total_events', 1)->assertJsonPath('events.0.id', $soon->id);
        $this->getJson('/api/registration/analytics?from=2026-12-31&to=2026-01-01')->assertUnprocessable();
    }
}
