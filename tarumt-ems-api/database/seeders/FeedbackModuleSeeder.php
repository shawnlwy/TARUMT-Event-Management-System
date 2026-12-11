<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Seeds realistic TAR UMT sample data for demonstrating:
 *              - Completed event with Participant Event Feedback ('event') & Staff Organizer Evaluation ('organizer')
 *              - Completed event without a form (for Organizer form creation demo)
 *              - Ongoing/Published event (to prove feedback is blocked until event is completed)
 */

namespace Database\Seeders;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventCategory;
use App\Models\EventRegistration;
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
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

class FeedbackModuleSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Seed Roles
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['description' => 'System Administrator']);
        $organizerRole = Role::firstOrCreate(['name' => 'organizer'], ['description' => 'Event Organizer']);
        $staffRole = Role::firstOrCreate(['name' => 'staff'], ['description' => 'TAR UMT Staff']);
        $studentRole = Role::firstOrCreate(['name' => 'student'], ['description' => 'TAR UMT Student']);

        $defaultPassword = Hash::make('Password123!');

        // 2. Seed Users
        User::firstOrCreate(
            ['email' => 'admin@tarumt.edu.my'],
            [
                'role_id' => $adminRole->id,
                'university_id' => 'ADM0001',
                'full_name' => 'Dr. Lim Wei Ming',
                'password' => $defaultPassword,
                'phone' => '012-3456789',
                'faculty' => 'Student Affairs Division',
                'status' => 'active',
            ]
        );

        $organizer = User::firstOrCreate(
            ['email' => 'organizer@tarumt.edu.my'],
            [
                'role_id' => $organizerRole->id,
                'university_id' => 'ORG1001',
                'full_name' => 'Tan Jia Hao',
                'password' => $defaultPassword,
                'phone' => '016-2233445',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        $student1 = User::firstOrCreate(
            ['email' => 'student1@tarumt.edu.my'],
            [
                'role_id' => $studentRole->id,
                'university_id' => '24WMR01001',
                'full_name' => 'Wong Mei Ling',
                'password' => $defaultPassword,
                'phone' => '011-22331100',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        $student2 = User::firstOrCreate(
            ['email' => 'student2@tarumt.edu.my'],
            [
                'role_id' => $studentRole->id,
                'university_id' => '24WMR01002',
                'full_name' => 'Muhammad Aiman Hakim',
                'password' => $defaultPassword,
                'phone' => '019-5544332',
                'faculty' => 'FAFB',
                'status' => 'active',
            ]
        );

        $student3 = User::firstOrCreate(
            ['email' => 'student3@tarumt.edu.my'],
            [
                'role_id' => $studentRole->id,
                'university_id' => '24WMR01003',
                'full_name' => 'Priya Nair',
                'password' => $defaultPassword,
                'phone' => '017-8877665',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        $staff1 = User::firstOrCreate(
            ['email' => 'staff@tarumt.edu.my'],
            [
                'role_id' => $staffRole->id,
                'university_id' => 'STF2001',
                'full_name' => 'Ms. Chong Siew Fern',
                'password' => $defaultPassword,
                'phone' => '012-9988776',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        $staff2 = User::firstOrCreate(
            ['email' => 'staff2@tarumt.edu.my'],
            [
                'role_id' => $staffRole->id,
                'university_id' => 'STF2002',
                'full_name' => 'Mr. Raj Kumar',
                'password' => $defaultPassword,
                'phone' => '013-4455667',
                'faculty' => 'Student Affairs Division',
                'status' => 'active',
            ]
        );

        // 3. Seed Event Categories
        $workshopCat = EventCategory::firstOrCreate(
            ['name' => 'Workshop'],
            ['description' => 'Hands-on technical and soft-skill workshops']
        );
        $seminarCat = EventCategory::firstOrCreate(
            ['name' => 'Seminar'],
            ['description' => 'Academic talks and industry sharing sessions']
        );
        $competitionCat = EventCategory::firstOrCreate(
            ['name' => 'Competition'],
            ['description' => 'Hackathons and university competitions']
        );

        // 4. Seed Events
        $event1 = Event::firstOrCreate(
            ['title' => 'TAR UMT Full-Stack Web Security Workshop 2026'],
            [
                'organizer_id' => $organizer->id,
                'category_id' => $workshopCat->id,
                'description' => 'Hands-on workshop covering OWASP Top 10, Laravel Sanctum security, and REST API design for FOCS students.',
                'max_capacity' => 80,
                'registration_deadline' => now()->subDays(5),
                'status' => 'completed',
                'published_at' => now()->subDays(14),
            ]
        );

        $event2 = Event::firstOrCreate(
            ['title' => 'AI & Cloud Career Readiness Seminar'],
            [
                'organizer_id' => $organizer->id,
                'category_id' => $seminarCat->id,
                'description' => 'Industry speakers sharing practical guidance on software engineering, cloud architecture, and technical interviews.',
                'max_capacity' => 150,
                'registration_deadline' => now()->subDays(3),
                'status' => 'completed',
                'published_at' => now()->subDays(10),
            ]
        );

        $event3 = Event::firstOrCreate(
            ['title' => 'TAR UMT Annual Hackathon 2026 (Upcoming)'],
            [
                'organizer_id' => $organizer->id,
                'category_id' => $competitionCat->id,
                'description' => '24-hour campus hackathon — still upcoming (published), so feedback and evaluation remain locked until completed.',
                'max_capacity' => 120,
                'registration_deadline' => now()->addDays(10),
                'status' => 'published',
                'published_at' => now()->subDays(2),
            ]
        );

        // 5. Seed Registrations & Attendance Logs
        foreach ([$student1, $student2, $student3] as $index => $participant) {
            $reg1 = EventRegistration::firstOrCreate(
                ['event_id' => $event1->id, 'user_id' => $participant->id],
                [
                    'qr_token' => 'QR-EVT1-USR' . $participant->id . '-' . ($index + 101),
                    'status' => 'registered',
                    'registered_at' => now()->subDays(7),
                ]
            );

            AttendanceLog::firstOrCreate(
                ['registration_id' => $reg1->id, 'schedule_id' => null],
                [
                    'checked_in_by' => $organizer->id,
                    'check_in_method' => 'qr_scan',
                    'checked_in_at' => now()->subDays(2),
                ]
            );

            EventRegistration::firstOrCreate(
                ['event_id' => $event2->id, 'user_id' => $participant->id],
                [
                    'qr_token' => 'QR-EVT2-USR' . $participant->id . '-' . ($index + 201),
                    'status' => 'registered',
                    'registered_at' => now()->subDays(4),
                ]
            );

            EventRegistration::firstOrCreate(
                ['event_id' => $event3->id, 'user_id' => $participant->id],
                [
                    'qr_token' => 'QR-EVT3-USR' . $participant->id . '-' . ($index + 301),
                    'status' => 'registered',
                    'registered_at' => now()->subDay(),
                ]
            );
        }

        // 5b. Seed Approved Event Staff (Module 4 event_staff table) so staff1 & staff2 can evaluate the organizer
        if (Schema::hasTable('event_staff')) {
            foreach ([$event1, $event2, $event3] as $evt) {
                foreach ([$staff1, $staff2] as $staffMember) {
                    DB::table('event_staff')->updateOrInsert(
                        ['event_id' => $evt->id, 'user_id' => $staffMember->id],
                        [
                            'status' => 'approved',
                            'message' => 'Assigned as event support staff for TAR UMT event operations.',
                            'decided_by' => $organizer->id,
                            'decided_at' => now()->subDays(5),
                            'created_at' => now()->subDays(6),
                            'updated_at' => now()->subDays(5),
                        ]
                    );
                }
            }
        }

        // 6. Seed Feedback Form + Participant Event Questions + Staff Organizer Questions for Event 1
        $form1 = FeedbackForm::firstOrCreate(
            ['event_id' => $event1->id],
            [
                'title' => 'Post-Event Feedback & Organizer Evaluation: Web Security Workshop',
                'description' => 'Participants evaluate the event experience; TAR UMT staff evaluate the organizer performance.',
                'is_open' => true,
                'closes_at' => now()->addDays(14),
            ]
        );

        // Participant Event Feedback Questions ('event')
        $q1 = FeedbackQuestion::updateOrCreate(
            ['form_id' => $form1->id, 'display_order' => 1],
            [
                'target_type' => 'event',
                'question_text' => 'How relevant and practical was the workshop content?',
                'question_type' => 'rating',
                'options_json' => null,
                'is_required' => true,
            ]
        );

        $q2 = FeedbackQuestion::updateOrCreate(
            ['form_id' => $form1->id, 'display_order' => 2],
            [
                'target_type' => 'event',
                'question_text' => 'How effective was the speaker in explaining security concepts?',
                'question_type' => 'rating',
                'options_json' => null,
                'is_required' => true,
            ]
        );

        $q3 = FeedbackQuestion::updateOrCreate(
            ['form_id' => $form1->id, 'display_order' => 3],
            [
                'target_type' => 'event',
                'question_text' => 'Which part of the workshop did you find most valuable?',
                'question_type' => 'multiple_choice',
                'options_json' => ['OWASP Live Demo', 'Laravel Sanctum Lab', 'Q&A Session', 'Networking'],
                'is_required' => true,
            ]
        );

        $q4 = FeedbackQuestion::updateOrCreate(
            ['form_id' => $form1->id, 'display_order' => 4],
            [
                'target_type' => 'event',
                'question_text' => 'What suggestions do you have to improve future workshops?',
                'question_type' => 'text',
                'options_json' => null,
                'is_required' => false,
            ]
        );

        // Staff Organizer Evaluation Questions ('organizer')
        $q5 = FeedbackQuestion::updateOrCreate(
            ['form_id' => $form1->id, 'display_order' => 5],
            [
                'target_type' => 'organizer',
                'question_text' => 'How effectively did the organizer manage event planning, schedule, and venue coordination?',
                'question_type' => 'rating',
                'options_json' => null,
                'is_required' => true,
            ]
        );

        $q6 = FeedbackQuestion::updateOrCreate(
            ['form_id' => $form1->id, 'display_order' => 6],
            [
                'target_type' => 'organizer',
                'question_text' => 'How would you rate the organizer\'s compliance with TAR UMT procedures and safety guidelines?',
                'question_type' => 'multiple_choice',
                'options_json' => ['Exceeds Expectations', 'Meets Expectations', 'Needs Minor Improvement', 'Unsatisfactory'],
                'is_required' => true,
            ]
        );

        $q7 = FeedbackQuestion::updateOrCreate(
            ['form_id' => $form1->id, 'display_order' => 7],
            [
                'target_type' => 'organizer',
                'question_text' => 'Staff remarks and recommendations for the organizer:',
                'question_type' => 'text',
                'options_json' => null,
                'is_required' => false,
            ]
        );

        // Also seed a form on Event 3 (published/upcoming) so you can demo post-event lock!
        $form3 = FeedbackForm::firstOrCreate(
            ['event_id' => $event3->id],
            [
                'title' => 'Hackathon 2026 Post-Event Evaluation (Locked Until Completed)',
                'description' => 'Prepared in advance; submissions will unlock once the Hackathon status becomes completed.',
                'is_open' => true,
                'closes_at' => now()->addDays(30),
            ]
        );

        FeedbackQuestion::firstOrCreate(
            ['form_id' => $form3->id, 'display_order' => 1],
            [
                'target_type' => 'event',
                'question_text' => 'How well organized were the hackathon tracks and mentoring sessions?',
                'question_type' => 'rating',
                'is_required' => true,
            ]
        );

        // 7. Seed Submissions (2 Participant Event Feedbacks + 1 Staff Organizer Evaluation)
        //    Student 3 & Staff 2 have NOT submitted yet so you can demo both roles live!
        $subject = new FeedbackSubmissionSubject();
        $subject->attach(new RatingStatisticsObserver());
        $subject->attach(new LowRatingAlertObserver(2));
        $subject->attach(new EvaluationAuditObserver());

        if (!FeedbackSubmission::where('form_id', $form1->id)->where('user_id', $student1->id)->exists()) {
            $sub1 = FeedbackSubmission::create([
                'form_id' => $form1->id,
                'user_id' => $student1->id,
                'evaluation_type' => 'event',
                'overall_rating' => 5,
                'comments' => 'Very engaging hands-on lab! The OWASP examples were directly useful for our coursework.',
                'submitted_at' => now()->subHours(20),
            ]);
            FeedbackAnswer::create(['submission_id' => $sub1->id, 'question_id' => $q1->id, 'rating_value' => 5]);
            FeedbackAnswer::create(['submission_id' => $sub1->id, 'question_id' => $q2->id, 'rating_value' => 5]);
            FeedbackAnswer::create(['submission_id' => $sub1->id, 'question_id' => $q3->id, 'answer_text' => 'OWASP Live Demo']);
            FeedbackAnswer::create(['submission_id' => $sub1->id, 'question_id' => $q4->id, 'answer_text' => 'Please share the lab slides earlier next time.']);
            $sub1->load(['form.event', 'user']);
            $subject->recordSubmissionEvent($sub1, 'submitted');
        }

        if (!FeedbackSubmission::where('form_id', $form1->id)->where('user_id', $student2->id)->exists()) {
            $sub2 = FeedbackSubmission::create([
                'form_id' => $form1->id,
                'user_id' => $student2->id,
                'evaluation_type' => 'event',
                'overall_rating' => 2,
                'comments' => 'The Wi-Fi in the lecture hall dropped during the live coding section and pacing felt rushed.',
                'submitted_at' => now()->subHours(10),
            ]);
            FeedbackAnswer::create(['submission_id' => $sub2->id, 'question_id' => $q1->id, 'rating_value' => 3]);
            FeedbackAnswer::create(['submission_id' => $sub2->id, 'question_id' => $q2->id, 'rating_value' => 2]);
            FeedbackAnswer::create(['submission_id' => $sub2->id, 'question_id' => $q3->id, 'answer_text' => 'Laravel Sanctum Lab']);
            FeedbackAnswer::create(['submission_id' => $sub2->id, 'question_id' => $q4->id, 'answer_text' => 'Extend the session by 30 minutes and test Wi-Fi beforehand.']);
            $sub2->load(['form.event', 'user']);
            $subject->recordSubmissionEvent($sub2, 'submitted');
        }

        if (!FeedbackSubmission::where('form_id', $form1->id)->where('user_id', $staff1->id)->exists()) {
            $sub3 = FeedbackSubmission::create([
                'form_id' => $form1->id,
                'user_id' => $staff1->id,
                'evaluation_type' => 'organizer',
                'overall_rating' => 4,
                'comments' => 'Organizer handled venue booking, registration flow, and speaker coordination professionally. Minor AV delay at start.',
                'submitted_at' => now()->subHours(5),
            ]);
            FeedbackAnswer::create(['submission_id' => $sub3->id, 'question_id' => $q5->id, 'rating_value' => 4]);
            FeedbackAnswer::create(['submission_id' => $sub3->id, 'question_id' => $q6->id, 'answer_text' => 'Meets Expectations']);
            FeedbackAnswer::create(['submission_id' => $sub3->id, 'question_id' => $q7->id, 'answer_text' => 'Complete projector and Wi-Fi rehearsal 30 minutes before doors open.']);
            $sub3->load(['form.event', 'user']);
            $subject->recordSubmissionEvent($sub3, 'submitted');
        }
    }
}
