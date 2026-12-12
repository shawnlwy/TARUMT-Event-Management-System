<?php

namespace Database\Seeders;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventApproval;
use App\Models\EventCategory;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\EventStaff;
use App\Models\FeedbackAnswer;
use App\Models\FeedbackForm;
use App\Models\FeedbackQuestion;
use App\Models\FeedbackSubmission;
use App\Models\Role;
use App\Models\User;
use App\Models\Venue;
use App\Models\VenueBooking;
use Carbon\CarbonImmutable;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class TeamDemoSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        if (!app()->environment('local', 'testing')) {
            throw new RuntimeException('TeamDemoSeeder is for local and testing environments.');
        }

        $password = 'Password123!';

        $accountsOnly = env('TEAM_DEMO_ACCOUNTS_ONLY', false) === true;
        $this->call(RoleSeeder::class);
        if ($accountsOnly) {
            DB::transaction(function () use ($password) {
                $this->account('admin', 'admin', $password);
                $this->account('organizer', 'organizer', $password);
                $this->account('member', 'attendee', $password);
            });
            $this->command?->info('Created team demo accounts for Admin, Organizer and Member.');

            return;
        }

        $date = env('TEAM_DEMO_START_DATE', '2026-12-14');
        $anchor = is_string($date) ? CarbonImmutable::createFromFormat('!Y-m-d', $date, 'Asia/Kuala_Lumpur') : null;
        if (!$anchor || $anchor->toDateString() !== $date) {
            throw new RuntimeException('TEAM_DEMO_START_DATE must use YYYY-MM-DD.');
        }

        DB::transaction(function () use ($password, $anchor) {
            $admin = $this->account('admin', 'admin', $password);
            $organizer = $this->account('organizer', 'organizer', $password);
            $attendee = $this->account('member', 'attendee', $password);
            $waiting = $this->account('member', 'waitlist', $password);
            $staff = $this->account('member', 'staff', $password);

            $building = Venue::firstOrCreate(['venue_name' => '[Team Demo] Learning Centre'], [
                'venue_type' => 'Building', 'has_children' => true, 'max_capacity' => 100,
                'is_bookable' => true, 'status' => 'active',
            ]);
            $room = Venue::firstOrCreate(['venue_name' => '[Team Demo] Training Room'], [
                'parent_venue_id' => $building->getKey(), 'venue_type' => 'Classroom', 'floor' => '1',
                'max_capacity' => 30, 'is_bookable' => true, 'status' => 'active',
            ]);
            Venue::firstOrCreate(['venue_name' => '[Team Demo] Seminar Hall'], [
                'venue_type' => 'Hall', 'max_capacity' => 60, 'is_bookable' => false, 'status' => 'maintenance',
            ]);

            $category = EventCategory::firstOrCreate(['name' => 'Workshop']);
            foreach ([
                ['Campus Welcome Briefing', 'published', 0, 'approved'],
                ['Registration & Feedback Workshop', 'completed', -3, 'completed'],
                ['Event Planning Practice', 'pending_approval', 2, null],
            ] as [$title, $status, $offset, $bookingStatus]) {
                $day = $anchor->addDays($offset);
                $event = Event::firstOrCreate(['organizer_id' => $organizer->id, 'title' => '[Team Demo] '.$title], [
                    'category_id' => $category->id, 'description' => 'Shared test scenario for the team.',
                    'status' => $status, 'max_capacity' => 1, 'requires_registration' => true,
                    'published_at' => $bookingStatus ? $day->subDays(7)->utc() : null,
                ]);
                $session = EventSchedule::firstOrCreate(['event_id' => $event->id, 'session_title' => 'Main Session'], [
                    'start_datetime' => $day->setHour(10)->utc(), 'end_datetime' => $day->setHour(12)->utc(),
                ]);

                if (!$bookingStatus) {
                    continue;
                }

                EventApproval::firstOrCreate(['event_id' => $event->id, 'admin_id' => $admin->id, 'decision' => 'approved']);
                VenueBooking::firstOrCreate(['event_id' => $event->id, 'venue_id' => $room->getKey()], [
                    'requested_by' => $organizer->id, 'approved_by' => $admin->id,
                    'start_datetime' => $session->start_datetime, 'end_datetime' => $session->end_datetime,
                    'status' => $bookingStatus,
                ]);
                $registration = $this->register($event, $attendee, $day, 'registered');
                EventStaff::firstOrCreate(['event_id' => $event->id, 'user_id' => $staff->id], [
                    'status' => 'approved', 'decided_by' => $organizer->id, 'decided_at' => $day->subDay()->utc(),
                ]);

                if ($status === 'published') {
                    $this->register($event, $waiting, $day, 'waitlisted');
                    continue;
                }

                AttendanceLog::firstOrCreate(['registration_id' => $registration->id, 'schedule_id' => $session->id], [
                    'checked_in_by' => $organizer->id, 'check_in_method' => 'manual',
                    'checked_in_at' => $session->start_datetime,
                ]);
                $form = FeedbackForm::firstOrCreate(['event_id' => $event->id], [
                    'title' => 'Workshop Feedback', 'is_open' => true, 'closes_at' => $anchor->addDays(14)->utc(),
                ]);
                $question = FeedbackQuestion::firstOrCreate(['form_id' => $form->id, 'question_text' => 'How useful was the workshop?'], [
                    'question_type' => 'rating', 'target_type' => 'event', 'is_required' => true, 'display_order' => 1,
                ]);
                $submission = FeedbackSubmission::firstOrCreate(['form_id' => $form->id, 'user_id' => $attendee->id], [
                    'evaluation_type' => 'event', 'overall_rating' => 5, 'submitted_at' => $session->end_datetime,
                ]);
                FeedbackAnswer::firstOrCreate(['submission_id' => $submission->id, 'question_id' => $question->id], ['rating_value' => 5]);
            }
        });

        $this->command?->info('Team demo accounts: admin, organizer, attendee, waitlist, and staff @ems-demo.test.');
    }

    private function account(string $roleName, string $alias, string $password): User
    {
        $role = Role::where('name', $roleName)->firstOrFail();
        return User::firstOrCreate(['email' => $alias.'@ems-demo.test'], [
            'role_id' => $role->id, 'university_id' => 'TEAM-'.strtoupper($alias),
            'full_name' => 'Team Demo '.ucfirst($alias), 'password' => $password, 'status' => 'active',
        ]);
    }

    private function register(Event $event, User $user, CarbonImmutable $day, string $status): EventRegistration
    {
        return EventRegistration::firstOrCreate(['event_id' => $event->id, 'user_id' => $user->id], [
            'qr_token' => Str::random(64), 'status' => $status,
            'waitlist_position' => $status === 'waitlisted' ? 1 : null,
            'registered_at' => $day->subDay()->utc(),
        ]);
    }
}
