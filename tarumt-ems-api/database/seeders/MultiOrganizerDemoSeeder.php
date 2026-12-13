<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Seeds 4 additional TAR UMT organizers and 8 events (4 ended/completed, 4 upcoming/future)
 *              with registrations, QR attendance logs, approved event staff, feedback forms, and sample ratings
 *              for comprehensive multi-organizer RBAC & post-event testing.
 */

namespace Database\Seeders;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventCategory;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\FeedbackAnswer;
use App\Models\FeedbackForm;
use App\Models\FeedbackQuestion;
use App\Models\FeedbackSubmission;
use App\Models\Role;
use App\Models\User;
use App\Patterns\Observer\EvaluationAuditObserver;
use App\Patterns\Observer\FeedbackSubmissionSubject;
use App\Patterns\Observer\LowRatingAlertObserver;
use App\Patterns\Observer\RatingStatisticsObserver;
use App\Services\Feedback\DefaultOrganizerQuestionsService;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

class MultiOrganizerDemoSeeder extends Seeder
{
    private function klTime(int $daysOffset, int $hour, int $minute = 0): Carbon
    {
        return Carbon::now('Asia/Kuala_Lumpur')->addDays($daysOffset)->setTime($hour, $minute, 0)->utc();
    }

    public function run(): void
    {
        $organizerRole = Role::firstOrCreate(['name' => 'organizer'], ['description' => 'Event Organizer']);
        $memberRole = Role::firstOrCreate(['name' => 'member'], ['description' => 'Registered Member']);
        $defaultPassword = Hash::make('password');

        // Ensure existing demo members exist so we can attach registrations & staff records
        $student1 = User::where('email', 'student1@tarumt.edu.my')->first();
        $student2 = User::where('email', 'student2@tarumt.edu.my')->first();
        $student3 = User::where('email', 'student3@tarumt.edu.my')->first();
        $staff1 = User::where('email', 'staff@tarumt.edu.my')->first();
        $staff2 = User::where('email', 'staff2@tarumt.edu.my')->first();

        // Categories
        $workshopCat = EventCategory::firstOrCreate(['name' => 'Workshop'], ['description' => 'Hands-on technical workshops']);
        $seminarCat = EventCategory::firstOrCreate(['name' => 'Seminar'], ['description' => 'Academic and industry seminars']);
        $competitionCat = EventCategory::firstOrCreate(['name' => 'Competition'], ['description' => 'Competitions and pitch days']);
        $exhibitionCat = EventCategory::firstOrCreate(['name' => 'Exhibition'], ['description' => 'Campus showcases and expos']);

        // 1. Create 4 New Organizers
        $org2 = User::firstOrCreate(
            ['email' => 'organizer2@tarumt.edu.my'],
            [
                'role_id' => $organizerRole->id,
                'university_id' => 'ORG1002',
                'full_name' => 'Lee Kah Seng',
                'password' => $defaultPassword,
                'phone' => '012-4411223',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        $org3 = User::firstOrCreate(
            ['email' => 'organizer3@tarumt.edu.my'],
            [
                'role_id' => $organizerRole->id,
                'university_id' => 'ORG1003',
                'full_name' => 'Nurul Aina Safiyah',
                'password' => $defaultPassword,
                'phone' => '017-5522334',
                'faculty' => 'FAFB',
                'status' => 'active',
            ]
        );

        $org4 = User::firstOrCreate(
            ['email' => 'organizer4@tarumt.edu.my'],
            [
                'role_id' => $organizerRole->id,
                'university_id' => 'ORG1004',
                'full_name' => 'Jason Chong Wei Jie',
                'password' => $defaultPassword,
                'phone' => '016-6633445',
                'faculty' => 'FOET',
                'status' => 'active',
            ]
        );

        $org5 = User::firstOrCreate(
            ['email' => 'organizer5@tarumt.edu.my'],
            [
                'role_id' => $organizerRole->id,
                'university_id' => 'ORG1005',
                'full_name' => 'Siti Hajar Binti Roslan',
                'password' => $defaultPassword,
                'phone' => '019-7744556',
                'faculty' => 'FCCI',
                'status' => 'active',
            ]
        );

        // Helper to seed schedules, registrations, attendance, and staff
        $defaultOrgQuestions = app(DefaultOrganizerQuestionsService::class);
        $subject = new FeedbackSubmissionSubject();
        $subject->attach(new RatingStatisticsObserver());
        $subject->attach(new LowRatingAlertObserver(2));
        $subject->attach(new EvaluationAuditObserver());

        // =====================================================================
        // ORGANIZER 2 (Lee Kah Seng): 1 Ended + 1 Future Event
        // =====================================================================
        $evt2Ended = Event::firstOrCreate(
            ['title' => 'TAR UMT Mobile App Dev Bootcamp 2026'],
            [
                'organizer_id' => $org2->id,
                'category_id' => $workshopCat->id,
                'description' => 'Completed hands-on Flutter & Android Compose bootcamp organized by FOCS.',
                'max_capacity' => 60,
                'registration_deadline' => $this->klTime(-6, 17),
                'status' => 'completed',
                'published_at' => $this->klTime(-15, 9),
            ]
        );
        EventSchedule::firstOrCreate(
            ['event_id' => $evt2Ended->id, 'session_title' => 'Bootcamp Practical Session'],
            ['start_datetime' => $this->klTime(-3, 9), 'end_datetime' => $this->klTime(-3, 13)]
        );

        $evt2Future = Event::firstOrCreate(
            ['title' => 'TAR UMT DevOps & Docker Hands-On Lab'],
            [
                'organizer_id' => $org2->id,
                'category_id' => $workshopCat->id,
                'description' => 'Upcoming practical lab on Docker containers, CI/CD pipelines, and cloud deployment.',
                'max_capacity' => 50,
                'registration_deadline' => $this->klTime(5, 17),
                'status' => 'published',
                'published_at' => $this->klTime(-2, 10),
            ]
        );
        EventSchedule::firstOrCreate(
            ['event_id' => $evt2Future->id, 'session_title' => 'Docker Lab Session'],
            ['start_datetime' => $this->klTime(7, 10), 'end_datetime' => $this->klTime(7, 13)]
        );

        // =====================================================================
        // ORGANIZER 3 (Nurul Aina Safiyah): 1 Ended + 1 Future Event
        // =====================================================================
        $evt3Ended = Event::firstOrCreate(
            ['title' => 'TAR UMT Campus Entrepreneurship Pitch Day'],
            [
                'organizer_id' => $org3->id,
                'category_id' => $competitionCat->id,
                'description' => 'Completed student startup pitch competition judged by industry mentors.',
                'max_capacity' => 100,
                'registration_deadline' => $this->klTime(-8, 17),
                'status' => 'completed',
                'published_at' => $this->klTime(-20, 9),
            ]
        );
        EventSchedule::firstOrCreate(
            ['event_id' => $evt3Ended->id, 'session_title' => 'Final Pitch & Judging'],
            ['start_datetime' => $this->klTime(-4, 14), 'end_datetime' => $this->klTime(-4, 17)]
        );

        $evt3Future = Event::firstOrCreate(
            ['title' => 'Young Entrepreneurs Networking Night 2026'],
            [
                'organizer_id' => $org3->id,
                'category_id' => $seminarCat->id,
                'description' => 'Upcoming evening networking session connecting TAR UMT students with alumni founders.',
                'max_capacity' => 120,
                'registration_deadline' => $this->klTime(9, 17),
                'status' => 'published',
                'published_at' => $this->klTime(-1, 11),
            ]
        );
        EventSchedule::firstOrCreate(
            ['event_id' => $evt3Future->id, 'session_title' => 'Evening Networking Session'],
            ['start_datetime' => $this->klTime(12, 18), 'end_datetime' => $this->klTime(12, 21)]
        );

        // =====================================================================
        // ORGANIZER 4 (Jason Chong Wei Jie): 1 Ended + 1 Future Event
        // =====================================================================
        $evt4Ended = Event::firstOrCreate(
            ['title' => 'TAR UMT Robotics & IoT Showcase 2026'],
            [
                'organizer_id' => $org4->id,
                'category_id' => $exhibitionCat->id,
                'description' => 'Completed engineering showcase featuring autonomous robots and smart IoT prototypes.',
                'max_capacity' => 90,
                'registration_deadline' => $this->klTime(-7, 17),
                'status' => 'completed',
                'published_at' => $this->klTime(-16, 9),
            ]
        );
        EventSchedule::firstOrCreate(
            ['event_id' => $evt4Ended->id, 'session_title' => 'Exhibition Walkthrough'],
            ['start_datetime' => $this->klTime(-2, 10), 'end_datetime' => $this->klTime(-2, 16)]
        );

        $evt4Future = Event::firstOrCreate(
            ['title' => 'Smart Campus Arduino Workshop'],
            [
                'organizer_id' => $org4->id,
                'category_id' => $workshopCat->id,
                'description' => 'Upcoming beginner-friendly Arduino and sensor integration workshop hosted by FOET.',
                'max_capacity' => 40,
                'registration_deadline' => $this->klTime(6, 17),
                'status' => 'published',
                'published_at' => $this->klTime(-1, 9),
            ]
        );
        EventSchedule::firstOrCreate(
            ['event_id' => $evt4Future->id, 'session_title' => 'Arduino Wiring & Coding'],
            ['start_datetime' => $this->klTime(8, 14), 'end_datetime' => $this->klTime(8, 17)]
        );

        // =====================================================================
        // ORGANIZER 5 (Siti Hajar Binti Roslan): 1 Ended + 1 Future Event
        // =====================================================================
        $evt5Ended = Event::firstOrCreate(
            ['title' => 'TAR UMT UI/UX Design Sprint 2026'],
            [
                'organizer_id' => $org5->id,
                'category_id' => $workshopCat->id,
                'description' => 'Completed one-day Figma prototyping and usability testing sprint (no feedback form created yet for organizer form-creation testing).',
                'max_capacity' => 50,
                'registration_deadline' => $this->klTime(-5, 17),
                'status' => 'completed',
                'published_at' => $this->klTime(-14, 9),
            ]
        );
        EventSchedule::firstOrCreate(
            ['event_id' => $evt5Ended->id, 'session_title' => 'Design Sprint Session'],
            ['start_datetime' => $this->klTime(-2, 9), 'end_datetime' => $this->klTime(-2, 15)]
        );

        $evt5Future = Event::firstOrCreate(
            ['title' => 'Digital Media & Brand Storytelling Seminar'],
            [
                'organizer_id' => $org5->id,
                'category_id' => $seminarCat->id,
                'description' => 'Upcoming seminar on content strategy, video storytelling, and digital branding.',
                'max_capacity' => 110,
                'registration_deadline' => $this->klTime(10, 17),
                'status' => 'published',
                'published_at' => $this->klTime(-1, 14),
            ]
        );
        EventSchedule::firstOrCreate(
            ['event_id' => $evt5Future->id, 'session_title' => 'Keynote Seminar'],
            ['start_datetime' => $this->klTime(14, 10), 'end_datetime' => $this->klTime(14, 12)]
        );

        // =====================================================================
        // Registrations, QR Check-ins & Approved Event Staff
        // =====================================================================
        $registerAndCheckIn = function (?User $user, Event $event, ?User $scanner, bool $checkIn) {
            if (!$user) return;
            $reg = EventRegistration::firstOrCreate(
                ['event_id' => $event->id, 'user_id' => $user->id],
                [
                    'qr_token' => 'QR-MO-E' . $event->id . '-U' . $user->id,
                    'status' => 'registered',
                    'registered_at' => now()->subDays(5),
                ]
            );
            if ($checkIn && $scanner) {
                AttendanceLog::firstOrCreate(
                    ['registration_id' => $reg->id, 'schedule_id' => null],
                    [
                        'checked_in_by' => $scanner->id,
                        'check_in_method' => 'qr_scan',
                        'checked_in_at' => now()->subDays(2),
                    ]
                );
            }
        };

        $assignApprovedStaff = function (?User $staff, Event $event, User $decider) {
            if (!$staff || !Schema::hasTable('event_staff')) return;
            DB::table('event_staff')->updateOrInsert(
                ['event_id' => $event->id, 'user_id' => $staff->id],
                [
                    'status' => 'approved',
                    'message' => 'Approved event support staff for event operations.',
                    'decided_by' => $decider->id,
                    'decided_at' => now()->subDays(4),
                    'created_at' => now()->subDays(5),
                    'updated_at' => now()->subDays(4),
                ]
            );
        };

        // Attach participants & staff across the new events
        // Event 2 Ended (org2): student1, student2, student3 all QR-scanned; staff1 & staff2 approved
        foreach ([$student1, $student2, $student3] as $s) {
            $registerAndCheckIn($s, $evt2Ended, $org2, true);
        }
        $assignApprovedStaff($staff1, $evt2Ended, $org2);
        $assignApprovedStaff($staff2, $evt2Ended, $org2);
        $assignApprovedStaff($staff2, $evt2Future, $org2);

        // Event 3 Ended (org3): student1, student2, student3 all QR-scanned; staff1 & staff2 approved
        foreach ([$student1, $student2, $student3] as $s) {
            $registerAndCheckIn($s, $evt3Ended, $org3, true);
        }
        $assignApprovedStaff($staff1, $evt3Ended, $org3);
        $assignApprovedStaff($staff2, $evt3Ended, $org3);
        $assignApprovedStaff($staff2, $evt3Future, $org3);

        // Event 4 Ended (org4): student1 QR-scanned, student3 registered WITHOUT QR scan (to test QR lock!)
        $registerAndCheckIn($student1, $evt4Ended, $org4, true);
        $registerAndCheckIn($student3, $evt4Ended, $org4, false);
        $assignApprovedStaff($staff2, $evt4Ended, $org4);
        $registerAndCheckIn($student3, $evt4Future, $org4, false);

        // Event 5 Ended (org5): student1 QR-scanned; staff2 approved
        $registerAndCheckIn($student1, $evt5Ended, $org5, true);
        $assignApprovedStaff($staff2, $evt5Ended, $org5);

        // =====================================================================
        // Feedback Forms, Questions & Sample Submissions for Ended Events 2, 3, 4
        // (Leave Event 5 Ended without a form for org5 to test form creation!)
        // =====================================================================
        // Form for org2's ended event
        $form2 = FeedbackForm::firstOrCreate(
            ['event_id' => $evt2Ended->id],
            [
                'title' => 'Post-Event Feedback: Mobile App Dev Bootcamp',
                'description' => 'Rate the hands-on Flutter and Android sessions.',
                'is_open' => true,
                'closes_at' => now()->addDays(14),
            ]
        );
        $f2q1 = FeedbackQuestion::firstOrCreate(
            ['form_id' => $form2->id, 'display_order' => 1],
            ['target_type' => 'event', 'question_text' => 'How clear were the mobile app coding exercises?', 'question_type' => 'rating', 'is_required' => true]
        );
        $f2q2 = FeedbackQuestion::firstOrCreate(
            ['form_id' => $form2->id, 'display_order' => 2],
            ['target_type' => 'event', 'question_text' => 'Which framework did you enjoy most?', 'question_type' => 'multiple_choice', 'options_json' => ['Flutter', 'Jetpack Compose', 'Both'], 'is_required' => true]
        );
        $defaultOrgQuestions->ensureAttached($form2);

        if ($student1 && !FeedbackSubmission::where('form_id', $form2->id)->where('user_id', $student1->id)->exists()) {
            $sub = FeedbackSubmission::create([
                'form_id' => $form2->id,
                'user_id' => $student1->id,
                'evaluation_type' => 'event',
                'overall_rating' => 5,
                'comments' => 'Super clear live demo and helpful lab mentors!',
                'submitted_at' => now()->subHours(18),
            ]);
            FeedbackAnswer::create(['submission_id' => $sub->id, 'question_id' => $f2q1->id, 'rating_value' => 5]);
            FeedbackAnswer::create(['submission_id' => $sub->id, 'question_id' => $f2q2->id, 'answer_text' => 'Jetpack Compose']);
            $sub->load(['form.event', 'user']);
            $subject->recordSubmissionEvent($sub, 'submitted');
        }
        if ($staff1 && !FeedbackSubmission::where('form_id', $form2->id)->where('user_id', $staff1->id)->exists()) {
            $sub = FeedbackSubmission::create([
                'form_id' => $form2->id,
                'user_id' => $staff1->id,
                'evaluation_type' => 'organizer',
                'overall_rating' => 5,
                'comments' => 'Lee Kah Seng briefed all staff clearly before doors opened and ran right on schedule.',
                'submitted_at' => now()->subHours(12),
            ]);
            $sub->load(['form.event', 'user']);
            $subject->recordSubmissionEvent($sub, 'submitted');
        }

        // Form for org3's ended event (includes a low rating to test Observer alert!)
        $form3 = FeedbackForm::firstOrCreate(
            ['event_id' => $evt3Ended->id],
            [
                'title' => 'Post-Event Feedback: Entrepreneurship Pitch Day',
                'description' => 'Tell us about the pitching format, judges, and venue setup.',
                'is_open' => true,
                'closes_at' => now()->addDays(14),
            ]
        );
        $f3q1 = FeedbackQuestion::firstOrCreate(
            ['form_id' => $form3->id, 'display_order' => 1],
            ['target_type' => 'event', 'question_text' => 'How valuable was the judges feedback?', 'question_type' => 'rating', 'is_required' => true]
        );
        $defaultOrgQuestions->ensureAttached($form3);

        if ($student2 && !FeedbackSubmission::where('form_id', $form3->id)->where('user_id', $student2->id)->exists()) {
            $sub = FeedbackSubmission::create([
                'form_id' => $form3->id,
                'user_id' => $student2->id,
                'evaluation_type' => 'event',
                'overall_rating' => 2,
                'comments' => 'Microphone audio echoed in the hall and pitch timers were hard to see.',
                'submitted_at' => now()->subHours(14),
            ]);
            FeedbackAnswer::create(['submission_id' => $sub->id, 'question_id' => $f3q1->id, 'rating_value' => 3]);
            $sub->load(['form.event', 'user']);
            $subject->recordSubmissionEvent($sub, 'submitted');
        }
        if ($staff1 && !FeedbackSubmission::where('form_id', $form3->id)->where('user_id', $staff1->id)->exists()) {
            $sub = FeedbackSubmission::create([
                'form_id' => $form3->id,
                'user_id' => $staff1->id,
                'evaluation_type' => 'organizer',
                'overall_rating' => 4,
                'comments' => 'Well-coordinated event with smooth judge check-in; AV check could start earlier.',
                'submitted_at' => now()->subHours(8),
            ]);
            $sub->load(['form.event', 'user']);
            $subject->recordSubmissionEvent($sub, 'submitted');
        }

        // Form for org4's ended event
        $form4 = FeedbackForm::firstOrCreate(
            ['event_id' => $evt4Ended->id],
            [
                'title' => 'Post-Event Feedback: Robotics & IoT Showcase',
                'description' => 'Share your impressions of the student robotics booths and demos.',
                'is_open' => true,
                'closes_at' => now()->addDays(14),
            ]
        );
        $f4q1 = FeedbackQuestion::firstOrCreate(
            ['form_id' => $form4->id, 'display_order' => 1],
            ['target_type' => 'event', 'question_text' => 'How impressive were the robotics & IoT demonstrations?', 'question_type' => 'rating', 'is_required' => true]
        );
        $defaultOrgQuestions->ensureAttached($form4);

        if ($student1 && !FeedbackSubmission::where('form_id', $form4->id)->where('user_id', $student1->id)->exists()) {
            $sub = FeedbackSubmission::create([
                'form_id' => $form4->id,
                'user_id' => $student1->id,
                'evaluation_type' => 'event',
                'overall_rating' => 4,
                'comments' => 'Cool autonomous rover demos! More space between booths would help.',
                'submitted_at' => now()->subHours(6),
            ]);
            FeedbackAnswer::create(['submission_id' => $sub->id, 'question_id' => $f4q1->id, 'rating_value' => 4]);
            $sub->load(['form.event', 'user']);
            $subject->recordSubmissionEvent($sub, 'submitted');
        }

        // =====================================================================
        // ORGANIZER 6 (liewjy-wm23@student.tarc.edu.my): 1 Completed Event (ready for live feedback & email alert testing)
        // =====================================================================
        $org6 = User::firstOrCreate(
            ['email' => 'liewjy-wm23@student.tarc.edu.my'],
            [
                'role_id' => $organizerRole->id,
                'university_id' => 'ORG1006',
                'full_name' => 'Liew Jia Yi',
                'password' => $defaultPassword,
                'phone' => '012-8899001',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        $evt6Ended = Event::firstOrCreate(
            ['title' => 'TAR UMT Cloud & API Integration Workshop 2026'],
            [
                'organizer_id' => $org6->id,
                'category_id' => $workshopCat->id,
                'description' => 'Completed hands-on REST API, Laravel Sanctum, and cloud deployment workshop organized by FOCS.',
                'max_capacity' => 60,
                'registration_deadline' => $this->klTime(-5, 17),
                'status' => 'completed',
                'published_at' => $this->klTime(-12, 9),
            ]
        );
        EventSchedule::firstOrCreate(
            ['event_id' => $evt6Ended->id, 'session_title' => 'API & Cloud Practical Lab'],
            ['start_datetime' => $this->klTime(-2, 10), 'end_datetime' => $this->klTime(-2, 13)]
        );

        // Real email test participant (jeyiliew0217@gmail.com) — QR-checked-in on org6's completed event
        $gmailParticipant = User::firstOrCreate(
            ['email' => 'jeyiliew0217@gmail.com'],
            [
                'role_id' => $memberRole->id,
                'university_id' => '24WMR1006',
                'full_name' => 'Liew Je Yi',
                'password' => $defaultPassword,
                'phone' => '012-7788990',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        // Register & QR check-in demo students (left un-submitted so user can test reminder & email alerts!)
        $registerAndCheckIn($gmailParticipant, $evt6Ended, $org6, true);
        $registerAndCheckIn($student1, $evt6Ended, $org6, true);
        $registerAndCheckIn($student3, $evt6Ended, $org6, true);
        $assignApprovedStaff($staff1, $evt6Ended, $org6);

        $form6 = FeedbackForm::firstOrCreate(
            ['event_id' => $evt6Ended->id],
            [
                'title' => 'Post-Event Feedback: Cloud & API Integration Workshop',
                'description' => 'Share your feedback on the hands-on API integration lab and speaker delivery.',
                'is_open' => true,
                'closes_at' => now()->addDays(14),
            ]
        );
        FeedbackQuestion::firstOrCreate(
            ['form_id' => $form6->id, 'display_order' => 1],
            ['target_type' => 'event', 'question_text' => 'How practical and clear was the REST API hands-on session?', 'question_type' => 'rating', 'is_required' => true]
        );
        FeedbackQuestion::firstOrCreate(
            ['form_id' => $form6->id, 'display_order' => 2],
            ['target_type' => 'event', 'question_text' => 'Which topic was most helpful to you?', 'question_type' => 'multiple_choice', 'options_json' => ['REST API Design', 'Sanctum Authentication', 'Observer Pattern', 'Cloud Deployment'], 'is_required' => true]
        );
        FeedbackQuestion::firstOrCreate(
            ['form_id' => $form6->id, 'display_order' => 3],
            ['target_type' => 'event', 'question_text' => 'Any suggestions for future workshops?', 'question_type' => 'text', 'is_required' => false]
        );
        $defaultOrgQuestions->ensureAttached($form6);

        $this->command?->info('MultiOrganizerDemoSeeder done: organizer2..organizer5@tarumt.edu.my & liewjy-wm23@student.tarc.edu.my (password: password) + completed & upcoming events.');
    }
}
