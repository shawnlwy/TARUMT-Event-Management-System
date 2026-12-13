<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Extra demo events (full with queue, ended, cancelled, draft, multi-week).
 */

namespace Database\Seeders;

use App\Models\Event;
use App\Models\EventCategory;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Extra demo events for Module 4, one per situation worth showing:
 * open with seats, full with a waiting list, happening today (scan / walk-in),
 * finished with attendance (report), cancelled, draft (hidden), and an
 * unlimited multi-week series.
 *
 * Additive and safe to run twice: an event whose title already exists is
 * skipped. Uses the organizer and members created by Module4DemoSeeder.
 *
 *   php artisan db:seed --class=Module4MoreEventsSeeder
 */
class Module4MoreEventsSeeder extends Seeder
{
    /** Campus wall-clock time (MYT) stored as UTC — see Module4DemoSeeder::klTime. */
    private function kl(int $daysFromNow, int $hour, int $minute = 0): Carbon
    {
        return Carbon::now('Asia/Kuala_Lumpur')->addDays($daysFromNow)->setTime($hour, $minute, 0)->utc();
    }

    public function run(): void
    {
        $organizer = User::where('email', 'organizer@tarumt.edu.my')->firstOrFail();
        $students = User::whereHas('role', fn ($q) => $q->where('name', 'member'))->orderBy('id')->get();

        if ($students->count() < 4) {
            $this->command?->error('Needs the 4 members from Module4DemoSeeder.');

            return;
        }

        [$s1, $s2, $s3, $s4] = $students->take(4)->all();

        Model::unguarded(function () use ($organizer, $s1, $s2, $s3, $s4) {
            // Open, plenty of seats.
            $this->event($organizer, 'Career', 'Tech Career Fair 2026', [
                'description' => 'Meet over 30 employers hiring for internships and graduate roles in software, data and cybersecurity. Bring your CV.',
                'max_capacity' => 200,
                'registration_deadline' => $this->kl(6, 23, 59),
            ], [['Career Fair', 7, 10, 16]], ['registered' => [$s1, $s2]]);

            // Full: every seat taken and someone waiting.
            $this->event($organizer, 'Competition', 'Campus Hackathon: Build for TAR UMT', [
                'description' => 'A two-day team hackathon to build tools that make campus life easier. Teams of up to four; meals provided.',
                'max_capacity' => 3,
                'registration_deadline' => $this->kl(8, 23, 59),
            ], [['Day 1 — Kick-off & Build', 10, 9, 18], ['Day 2 — Demos & Judging', 11, 9, 15]],
                ['registered' => [$s1, $s2, $s3], 'waitlisted' => [$s4]]);

            // Today: scan tickets / add a walk-in (the 4th student isn't registered).
            $this->event($organizer, 'Talk', 'Mental Health Awareness Talk', [
                'description' => 'A counsellor from the Student Affairs Department talks about stress during exam season and where to get help on campus.',
                'max_capacity' => 50,
            ], [['Talk & Q&A', 0, 15, 17]], ['registered' => [$s1, $s2, $s3]]);

            // Finished last week, with attendance — for the attendance report.
            $badminton = $this->event($organizer, 'Sports', 'Badminton Friendly Tournament', [
                'description' => 'Doubles tournament at the sports complex, open to all skill levels. Rackets available to borrow.',
                'max_capacity' => 16,
                'status' => 'completed',
            ], [['Tournament', -7, 9, 13]], ['registered' => [$s1, $s2, $s3, $s4]]);

            if ($badminton) {
                $session = $badminton->schedules()->first();
                foreach ([$s1, $s2, $s3] as $i => $student) {
                    $registration = EventRegistration::where('event_id', $badminton->id)->where('user_id', $student->id)->first();
                    DB::table('attendance_logs')->insert([
                        'registration_id' => $registration->id,
                        'schedule_id' => $session->id,
                        'checked_in_by' => $organizer->id,
                        'check_in_method' => $i === 2 ? 'manual' : 'qr_scan',
                        'checked_in_at' => $session->start_datetime->copy()->addMinutes(5 + $i * 4),
                    ]);
                }
            }

            // Called off, but people had registered.
            $this->event($organizer, 'Club Activity', 'Photography Walk at Taman Tasik Titiwangsa', [
                'description' => 'An early-morning photo walk around the lake with the Photography Club. Any camera or phone is fine.',
                'max_capacity' => 20,
                'status' => 'cancelled',
                'cancellation_reason' => 'Heavy rain is forecast for the whole morning. We will announce a new date soon.',
            ], [['Photo Walk', 5, 7, 10]], ['registered' => [$s1, $s4]]);

            // Not published yet — students must not see it.
            $this->event($organizer, 'Cultural', 'Chinese New Year Cultural Night', [
                'description' => 'Lion dance, calligraphy corner and a reunion dinner buffet. Draft — details still being confirmed.',
                'max_capacity' => 300,
                'status' => 'draft',
            ], [['Cultural Night', 70, 19, 22]]);

            // Unlimited seats, several sessions across weeks.
            $this->event($organizer, 'Workshop', 'Python for Data Analysis (3-Week Series)', [
                'description' => 'Three Saturday-afternoon sessions: pandas basics, cleaning real data, and charts with matplotlib. Bring a laptop.',
                'max_capacity' => 0,
                'registration_deadline' => $this->kl(13, 23, 59),
            ], [['Week 1 — pandas Basics', 14, 14, 17], ['Week 2 — Cleaning Data', 21, 14, 17], ['Week 3 — Charts', 28, 14, 17]]);
        });
    }

    /**
     * @param array<int, array{string, int, int, int}> $sessions [title, daysFromNow, startHour, endHour]
     * @param array<string, User[]> $registrations status => students (waitlisted are queued in order)
     */
    private function event(User $organizer, string $category, string $title, array $attributes, array $sessions, array $registrations = []): ?Event
    {
        if (Event::where('title', $title)->exists()) {
            $this->command?->warn("Skipped (already exists): {$title}");

            return null;
        }

        $status = $attributes['status'] ?? 'published';
        $event = Event::create($attributes + [
            'organizer_id' => $organizer->id,
            'category_id' => EventCategory::firstOrCreate(['name' => $category], ['description' => "{$category} events"])->id,
            'title' => $title,
            'status' => $status,
            'published_at' => $status === 'draft' ? null : now()->subDays(10),
        ]);

        foreach ($sessions as [$sessionTitle, $days, $from, $to]) {
            EventSchedule::create([
                'event_id' => $event->id,
                'session_title' => $sessionTitle,
                'start_datetime' => $this->kl($days, $from),
                'end_datetime' => $this->kl($days, $to),
            ]);
        }

        $position = 0;
        foreach ($registrations as $regStatus => $people) {
            foreach ($people as $i => $person) {
                EventRegistration::create([
                    'event_id' => $event->id,
                    'user_id' => $person->id,
                    'qr_token' => Str::random(64),
                    'status' => $regStatus,
                    'waitlist_position' => $regStatus === 'waitlisted' ? ++$position : null,
                    'registered_at' => now()->subDays(9)->addHours($i),
                ]);
            }
        }

        $this->command?->info("Added #{$event->id}: {$title}");

        return $event;
    }
}
