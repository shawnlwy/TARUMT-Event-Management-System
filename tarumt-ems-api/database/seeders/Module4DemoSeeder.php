<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Demo data: organizer, members, events and registrations.
 */

namespace Database\Seeders;

use App\Models\Event;
use App\Models\EventCategory;
use App\Models\EventSchedule;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

/**
 * Demo data for manually exercising Module 4 (Event Registration &
 * Attendance Management) in the browser: one organizer, a few members, and
 * two published events that exercise both realistic shapes attendance
 * tracking has to handle:
 *
 *  - A single-session event (exactly one event_schedules row) — the event
 *    still has a real date/time (the shared `events` table has no date
 *    column of its own; `event_schedules` is the only place "when" lives),
 *    but there's nothing to *choose* between, so the UI auto-selects it
 *    instead of showing a one-option dropdown.
 *  - A multi-session workshop (two event_schedules rows, morning +
 *    afternoon) — the organizer must pick *which* session they're checking
 *    someone into, and the attendance report breaks down per session
 *    instead of collapsing the whole event into one flag.
 *
 * Scoped to this module only — does not touch other modules' demo data.
 */
class Module4DemoSeeder extends Seeder
{
    /**
     * The app's configured timezone is UTC (config/app.php, shared with
     * every other module — not ours to change this late), and Eloquent's
     * datetime cast stores/reads the naive wall-clock digits it's given
     * straight against *that* timezone. So a bare `now()->setTime(9, 0)`
     * stores "09:00" meaning 9am UTC, not 9am campus time — and TAR UMT is
     * in Kuala Lumpur (UTC+8), so that session would actually render to a
     * student as 5pm. Building the wall-clock time anchored to
     * Asia/Kuala_Lumpur and then converting *that instant* to UTC (the
     * trailing ->utc()) is what makes "9am" in the seeder really mean 9am
     * on a Malaysia campus, not silently drift 8 hours.
     */
    private function klTime(int $daysFromNow, int $hour, int $minute = 0): Carbon
    {
        return Carbon::now('Asia/Kuala_Lumpur')->addDays($daysFromNow)->setTime($hour, $minute, 0)->utc();
    }

    public function run(): void
    {
        $organizer = User::factory()->role('organizer')->create([
            'full_name' => 'Demo Organizer',
            'email' => 'organizer@tarumt.edu.my',
            'password' => 'password',
        ]);

        // Module 1's factory gives each account a random password, so the
        // demo accounts set theirs explicitly.
        $students = User::factory()->role('member')->count(4)->create(['password' => 'password']);

        $category = EventCategory::firstOrCreate(
            ['name' => 'Workshop'],
            ['description' => 'Hands-on workshops and training sessions']
        );

        // Small capacity so the waiting-list path is easy to trigger; a
        // single schedule row so it still has a real, bookable date.
        $talk = Event::factory()->create([
            'organizer_id' => $organizer->id,
            'category_id' => $category->id,
            'title' => 'Intro to Web Services Workshop',
            'description' => 'A demo event for testing registration, waitlist and QR check-in.',
            'max_capacity' => 2,
            'status' => 'published',
        ]);

        $talkSession = EventSchedule::create([
            'event_id' => $talk->id,
            'session_title' => 'Full Session',
            'start_datetime' => $this->klTime(2, 10),
            'end_datetime' => $this->klTime(2, 12),
        ]);

        // Multi-session event: two real sessions on the same day, so the
        // organizer's check-in flow and the attendance report both have to
        // be session-aware to be realistic.
        $bootcamp = Event::factory()->create([
            'organizer_id' => $organizer->id,
            'category_id' => $category->id,
            'title' => 'Full-Day Laravel Bootcamp',
            'description' => 'A two-session demo event (morning + afternoon) for testing per-session attendance tracking.',
            'max_capacity' => 0,
            'status' => 'published',
        ]);

        $morning = EventSchedule::create([
            'event_id' => $bootcamp->id,
            'session_title' => 'Morning Session — Fundamentals',
            'start_datetime' => $this->klTime(3, 9),
            'end_datetime' => $this->klTime(3, 12),
        ]);

        $afternoon = EventSchedule::create([
            'event_id' => $bootcamp->id,
            'session_title' => 'Afternoon Session — Hands-on Lab',
            'start_datetime' => $this->klTime(3, 14),
            'end_datetime' => $this->klTime(3, 17),
        ]);

        $this->command?->info("Demo organizer: organizer@tarumt.edu.my / password");
        $this->command?->info("Demo members: {$students->pluck('email')->implode(', ')} / password");
        $this->command?->info("Demo event #{$talk->id}: {$talk->title} (single session #{$talkSession->id}, capacity 2)");
        $this->command?->info("Demo event #{$bootcamp->id}: {$bootcamp->title} (sessions #{$morning->id} & #{$afternoon->id})");
    }
}
