<?php
/**
 * Contributors: LIM WEI YANG
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): TAN LI JUN, CHEE CHUUN MUN, LIM WEI YANG, WEE JUN ZE, LIEW JE YI
 */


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
use App\Services\Feedback\DefaultOrganizerQuestionsService;
use App\Services\Feedback\FeedbackAuthorizationService;
use App\Services\VenueBooking\VenueAvailability;
use Carbon\CarbonImmutable;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class TeamDemoSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        if (!app()->environment('local', 'testing')) {
            throw new RuntimeException('TeamDemoSeeder is for local and testing environments.');
        }

        if (env('TEAM_DEMO_RESOURCES_ONLY', false) === true) {
            DB::transaction(fn () => $this->call(ResourceSeeder::class));

            return;
        }

        if (env('TEAM_DEMO_VENUES_ONLY', false) === true) {
            DB::transaction(fn () => $this->seedVenues());
            $this->command?->info('Team demo venues are ready.');

            return;
        }

        $password = 'Password123!';

        $accountsOnly = env('TEAM_DEMO_ACCOUNTS_ONLY', false) === true;
        $this->call(RoleSeeder::class);
        if ($accountsOnly) {
            DB::transaction(function () use ($password) {
                $this->account('admin', 'admin', $password);
                $this->account('organizer', 'organizer', $password);
                $this->account('organizer', 'organizer2', $password);
                $this->account('member', 'attendee', $password);
                $this->account('member', 'staff', $password);
            });
            $this->command?->info('Team demo accounts are ready: admin, organizer, organizer2, attendee and staff @ems-demo.test.');

            return;
        }

        $date = env('TEAM_DEMO_START_DATE', '2026-12-14');
        $anchor = is_string($date) ? CarbonImmutable::createFromFormat('!Y-m-d', $date, 'Asia/Kuala_Lumpur') : null;
        if (!$anchor || $anchor->toDateString() !== $date) {
            throw new RuntimeException('TEAM_DEMO_START_DATE must use YYYY-MM-DD.');
        }

        if (env('TEAM_DEMO_EVENTS_ONLY', false) === true) {
            DB::transaction(function () use ($password, $anchor) {
                $this->seedEvents(
                    $this->account('admin', 'admin', $password),
                    $this->account('organizer', 'organizer', $password),
                    $this->account('organizer', 'organizer2', $password),
                    $anchor,
                );
            });
            $this->command?->info('Team demo categories, events, schedules and approvals are ready.');

            return;
        }

        if (env('TEAM_DEMO_BOOKINGS_ONLY', false) === true) {
            DB::transaction(function () use ($password, $anchor) {
                $admin = $this->account('admin', 'admin', $password);
                $events = $this->seedEvents(
                    $admin,
                    $this->account('organizer', 'organizer', $password),
                    $this->account('organizer', 'organizer2', $password),
                    $anchor,
                );
                $this->seedVenueBookings($admin, $this->seedVenues(), $events, $anchor);
            });
            $this->command?->info('Team demo venue bookings are ready.');

            return;
        }

        if (env('TEAM_DEMO_ATTENDANCE_ONLY', false) === true) {
            DB::transaction(function () use ($password, $anchor) {
                $events = $this->seedEvents(
                    $this->account('admin', 'admin', $password),
                    $this->account('organizer', 'organizer', $password),
                    $this->account('organizer', 'organizer2', $password),
                    $anchor,
                );
                $this->seedParticipation(
                    $events,
                    $this->account('member', 'attendee', $password),
                    $this->account('member', 'waitlist', $password),
                    $this->account('member', 'staff', $password),
                );
            });
            $this->command?->info('Team demo registrations, staff and attendance are ready.');

            return;
        }

        if (env('TEAM_DEMO_FEEDBACK_ONLY', false) === true) {
            DB::transaction(function () use ($password, $anchor) {
                $events = $this->seedEvents(
                    $this->account('admin', 'admin', $password),
                    $this->account('organizer', 'organizer', $password),
                    $this->account('organizer', 'organizer2', $password),
                    $anchor,
                );
                $attendee = $this->account('member', 'attendee', $password);
                $staff = $this->account('member', 'staff', $password);
                $this->seedParticipation($events, $attendee, $this->account('member', 'waitlist', $password), $staff);
                $this->seedFeedback($events['Registration & Feedback Workshop'], $attendee, $staff, $anchor);
            });
            $this->command?->info('Team demo feedback submissions and answers are ready.');

            return;
        }

        DB::transaction(function () use ($password, $anchor) {
            $admin = $this->account('admin', 'admin', $password);
            $organizer = $this->account('organizer', 'organizer', $password);
            $organizer2 = $this->account('organizer', 'organizer2', $password);
            $attendee = $this->account('member', 'attendee', $password);
            $waiting = $this->account('member', 'waitlist', $password);
            $staff = $this->account('member', 'staff', $password);

            $this->call(ResourceSeeder::class);
            $room = $this->seedVenues();
            $events = $this->seedEvents($admin, $organizer, $organizer2, $anchor);
            $this->seedVenueBookings($admin, $room, $events, $anchor);

            $this->seedParticipation($events, $attendee, $waiting, $staff);
            $this->seedFeedback($events['Registration & Feedback Workshop'], $attendee, $staff, $anchor);
        });

        $this->command?->info('Team demo accounts: admin, organizer, organizer2, attendee, waitlist, and staff @ems-demo.test.');
    }

    private function seedFeedback(Event $event, User $attendee, User $staff, CarbonImmutable $anchor): void
    {
        if ($event->status !== 'completed') {
            $this->command?->warn('Skipped demo feedback because the workshop has not been completed.');

            return;
        }

        $session = $event->schedules()->where('session_title', 'Main Session')->firstOrFail();
        $form = FeedbackForm::firstOrCreate(['event_id' => $event->id], [
            'title' => 'Workshop Feedback', 'is_open' => true, 'closes_at' => $anchor->addDays(14)->utc(),
        ]);
        app(DefaultOrganizerQuestionsService::class)->ensureAttached($form);
        foreach ([
            ['How useful was the workshop?', 'rating'],
            ['What could we improve for the next workshop?', 'text'],
        ] as $index => [$text, $type]) {
            FeedbackQuestion::firstOrCreate([
                'form_id' => $form->id, 'target_type' => 'event', 'question_text' => $text,
            ], [
                'question_type' => $type, 'is_required' => true, 'display_order' => $index + 1,
            ]);
        }

        $authorization = app(FeedbackAuthorizationService::class);
        foreach ([
            [$attendee, 'event', 5, false, 'The examples made it easy to follow the workshop. More hands-on time would help.'],
            [$staff, 'organizer', 4, true, 'Check-in ran smoothly. Share the setup checklist with staff earlier next time.'],
        ] as [$user, $type, $rating, $anonymous, $comment]) {
            $eligibility = $authorization->checkSubmissionEligibility($user, $event);
            if (!$eligibility['eligible'] || $eligibility['evaluation_type'] !== $type) {
                $this->command?->warn('Skipped '.$type.' demo feedback: '.$eligibility['reason']);

                continue;
            }

            $submission = FeedbackSubmission::firstOrCreate(['form_id' => $form->id, 'user_id' => $user->id], [
                'evaluation_type' => $type, 'overall_rating' => $rating, 'is_anonymous' => $anonymous,
                'comments' => $comment, 'submitted_at' => $session->end_datetime->copy()->addMinutes(15),
            ]);
            if (!$submission->wasRecentlyCreated) {
                continue;
            }

            foreach ($form->questions()->where('target_type', $type)->get() as $question) {
                $answer = match ($question->question_type) {
                    'rating' => ['rating_value' => $rating],
                    'multiple_choice' => ['answer_text' => $question->options_json[0] ?? null],
                    default => ['answer_text' => $comment],
                };
                FeedbackAnswer::create(['submission_id' => $submission->id, 'question_id' => $question->id] + $answer);
            }
        }
    }

    private function seedParticipation(array $events, User $attendee, User $waiting, User $staff): void
    {
        foreach ([
            'Campus Welcome Briefing' => 'published',
            'Registration & Feedback Workshop' => 'completed',
        ] as $title => $status) {
            $event = $events[$title];
            if ($event->status !== $status) {
                $this->command?->warn('Skipped '.$event->title.' participation: expected status '.$status.'.');

                continue;
            }

            $session = $event->schedules()->where('session_title', 'Main Session')->firstOrFail();
            $day = $session->start_datetime->toImmutable()->setTimezone('Asia/Kuala_Lumpur')->startOfDay();
            $registration = $this->register($event, $attendee, $day, 'registered');
            $assignment = EventStaff::firstOrCreate(['event_id' => $event->id, 'user_id' => $staff->id], [
                'status' => 'approved', 'decided_by' => $event->organizer_id, 'decided_at' => $day->subDay()->utc(),
            ]);

            if ($status === 'published') {
                $this->register($event, $waiting, $day, 'waitlisted');
            } elseif ($registration->status === 'registered') {
                AttendanceLog::firstOrCreate(['registration_id' => $registration->id, 'schedule_id' => $session->id], [
                    'checked_in_by' => $assignment->status === 'approved' ? $staff->id : $event->organizer_id,
                    'check_in_method' => 'manual',
                    'checked_in_at' => $session->start_datetime,
                ]);
            }
        }
    }

    private function seedVenueBookings(User $admin, Venue $room, array $events, CarbonImmutable $anchor): void
    {
        $court = Venue::where('venue_name', '[Team Demo] Indoor Sports Court')->firstOrFail();
        $auditorium = Venue::where('venue_name', '[Team Demo] Auditorium')->firstOrFail();
        $meetingRoom = Venue::where('venue_name', '[Team Demo] Meeting Room')->firstOrFail();

        foreach ([
            ['Campus Welcome Briefing', 'Main Session', $room, 'approved'],
            ['Registration & Feedback Workshop', 'Main Session', $room, 'completed'],
            ['Campus Innovation Weekend', 'Day 1', $auditorium, 'pending'],
            ['Campus Innovation Weekend', 'Day 2', $auditorium, 'rejected'],
            ['Interfaculty Sports Days', 'Day 1', $court, 'approved'],
            ['Interfaculty Sports Days', 'Day 2', $court, 'cancelled'],
        ] as [$title, $sessionName, $venue, $status]) {
            $event = $events[$title];
            $session = $event->schedules()->where('session_title', $sessionName)->firstOrFail();
            $this->seedVenueBooking(
                $venue,
                $session->start_datetime->toImmutable(),
                $session->end_datetime->toImmutable(),
                $status,
                $event->organizer_id,
                in_array($status, ['pending', 'cancelled'], true) ? null : $admin->id,
                $event->id,
                '[Team Demo] '.$title.' – '.$sessionName,
            );
        }

        $this->seedVenueBooking(
            $meetingRoom,
            $anchor->addDays(3)->setHour(8),
            $anchor->addDays(4)->setHour(21),
            'approved',
            $admin->id,
            $admin->id,
            null,
            '[Team Demo] Two-day faculty planning meeting',
        );
    }

    private function seedVenueBooking(
        Venue $venue,
        CarbonImmutable $start,
        CarbonImmutable $end,
        string $status,
        int $requesterId,
        ?int $approverId,
        ?int $eventId,
        string $remarks,
    ): void {
        $key = [
            'venue_id' => $venue->getKey(),
            'event_id' => $eventId,
            'start_datetime' => $start->utc(),
            'end_datetime' => $end->utc(),
        ];
        if (VenueBooking::where($key)->exists()) {
            return;
        }

        if (in_array($status, ['approved', 'completed'], true)) {
            try {
                app(VenueAvailability::class)->requireBookableVenue($venue->getKey(), $start, $end);
            } catch (HttpExceptionInterface $exception) {
                if ($exception->getStatusCode() !== 409) {
                    throw $exception;
                }

                $this->command?->warn('Skipped '.$remarks.': '.$exception->getMessage());

                return;
            }

            // Repeat the lookup under the venue lock in case another seed run just inserted it.
            if (VenueBooking::where($key)->lockForUpdate()->first()) {
                return;
            }
        }

        VenueBooking::firstOrCreate($key, [
            'requested_by' => $requesterId,
            'approved_by' => $approverId,
            'status' => $status,
            'remarks' => $remarks,
        ]);
    }

    private function seedEvents(User $admin, User $organizer, User $organizer2, CarbonImmutable $anchor): array
    {
        $categories = [];
        foreach (['Workshop', 'Campus Life', 'Sports'] as $name) {
            $categories[$name] = EventCategory::firstOrCreate(['name' => $name]);
        }

        $events = [];
        foreach ([
            ['Campus Welcome Briefing', 'Campus Life', 'published', 0, 1, $organizer],
            ['Registration & Feedback Workshop', 'Workshop', 'completed', -3, 1, $organizer],
            ['Event Planning Practice', 'Workshop', 'pending_approval', 2, 1, $organizer],
            ['Campus Innovation Weekend', 'Workshop', 'approved', 5, 2, $organizer],
            ['Interfaculty Sports Days', 'Sports', 'published', 8, 2, $organizer2],
            ['Student Society Meetup', 'Campus Life', 'draft', 11, 1, $organizer2],
            ['Campus Wellness Workshop', 'Workshop', 'revision_requested', 13, 1, $organizer2],
            ['Interfaculty Futsal Clinic', 'Sports', 'cancelled', 16, 1, $organizer2],
            ['Student Leadership Forum', 'Campus Life', 'suspended', 18, 1, $organizer],
        ] as [$title, $category, $status, $offset, $days, $owner]) {
            $day = $anchor->addDays($offset);
            $published = in_array($status, ['published', 'completed', 'cancelled', 'suspended'], true);
            $event = Event::firstOrCreate(['organizer_id' => $owner->id, 'title' => '[Team Demo] '.$title], [
                'category_id' => $categories[$category]->id,
                'description' => 'Shared test scenario for the team.',
                'status' => $status,
                'max_capacity' => in_array($title, ['Campus Welcome Briefing', 'Registration & Feedback Workshop'], true) ? 1 : 30,
                'requires_registration' => true,
                'requires_venue' => true,
                'published_at' => $published ? $day->subDays(7)->utc() : null,
                'cancellation_reason' => $status === 'cancelled' ? 'Activity postponed due to a scheduling conflict.' : null,
                'suspension_reason' => $status === 'suspended' ? 'Awaiting confirmation of the revised programme.' : null,
            ]);

            for ($index = 0; $index < $days; $index++) {
                $sessionDay = $day->addDays($index);
                EventSchedule::firstOrCreate([
                    'event_id' => $event->id,
                    'session_title' => $days === 1 ? 'Main Session' : 'Day '.($index + 1),
                ], [
                    'setup_start_datetime' => $sessionDay->setHour(10)->utc(),
                    'start_datetime' => $sessionDay->setHour(10)->utc(),
                    'end_datetime' => $sessionDay->setHour(12)->utc(),
                    'teardown_end_datetime' => $sessionDay->setHour(12)->utc(),
                ]);
            }

            $decision = match ($status) {
                'revision_requested' => 'revision_requested',
                'approved', 'published', 'completed', 'cancelled', 'suspended' => 'approved',
                default => null,
            };
            if ($decision !== null) {
                EventApproval::firstOrCreate([
                    'event_id' => $event->id, 'admin_id' => $admin->id, 'decision' => $decision,
                ], [
                    'decided_at' => $day->subDays(8)->setHour(10)->utc(),
                    'remarks' => $decision === 'revision_requested' ? 'Please clarify the activity schedule.' : 'Approved for the team demo.',
                ]);
            }
            $events[$title] = $event;
        }

        return $events;
    }

    private function seedVenues(): Venue
    {
        $building = Venue::firstOrCreate(['venue_name' => '[Team Demo] Learning Centre'], [
            'venue_type' => 'Building', 'has_children' => true, 'max_capacity' => 100,
            'is_bookable' => true, 'status' => 'active',
            'description' => 'Main venue with training and laboratory rooms.',
        ]);
        $room = Venue::firstOrCreate(['venue_name' => '[Team Demo] Training Room'], [
            'parent_venue_id' => $building->getKey(), 'venue_type' => 'Classroom', 'floor' => '1',
            'max_capacity' => 30, 'is_bookable' => true, 'status' => 'active',
        ]);
        Venue::firstOrCreate(['venue_name' => '[Team Demo] Computing Laboratory'], [
            'parent_venue_id' => $building->getKey(), 'venue_type' => 'Laboratory', 'floor' => '2',
            'max_capacity' => 28, 'is_bookable' => true, 'status' => 'active',
        ]);

        foreach ([
            ['Auditorium', 'Hall', 180, true, 'active'],
            ['Seminar Hall', 'Hall', 60, false, 'maintenance'],
            ['Meeting Room', 'Meeting Room', 12, true, 'active'],
            ['Indoor Sports Court', 'Court', 80, true, 'active'],
            ['Outdoor Court', 'Court', 50, false, 'inactive'],
        ] as [$name, $type, $capacity, $bookable, $status]) {
            Venue::firstOrCreate(['venue_name' => '[Team Demo] '.$name], [
                'venue_type' => $type, 'max_capacity' => $capacity,
                'is_bookable' => $bookable, 'status' => $status,
            ]);
        }

        return $room;
    }

    private function account(string $roleName, string $alias, string $password): User
    {
        $role = Role::where('name', $roleName)->firstOrFail();
        return User::firstOrCreate(['email' => $alias.'@ems-demo.test'], [
            'role_id' => $role->id, 'university_id' => 'TEAM-'.strtoupper($alias),
            'full_name' => 'Team Demo '.($alias === 'organizer2' ? 'Organizer 2' : ucfirst($alias)), 'password' => $password, 'status' => 'active',
        ]);
    }

    private function register(Event $event, User $user, CarbonImmutable $day, string $status): EventRegistration
    {
        return EventRegistration::firstOrCreate(['event_id' => $event->id, 'user_id' => $user->id], [
            'qr_token' => Str::random(64), 'status' => $status,
            'waitlist_position' => $status === 'waitlisted' ? (int) $event->registrations()->max('waitlist_position') + 1 : null,
            'registered_at' => $day->subDay()->utc(),
        ]);
    }
}
