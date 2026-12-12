<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Seeds Module 5 feedback forms, questions, submissions, and completed demo events
 *              aligned with Module 1 & Module 4's role model (admin, organizer, member + event_staff).
 *              Default password for all demo accounts matches Module 4: 'password'.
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
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

class FeedbackModuleSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Ensure Module 1 / Module 4 roles exist
        $adminRole = Role::firstOrCreate(['name' => 'admin'], ['description' => 'System Administrator']);
        $organizerRole = Role::firstOrCreate(['name' => 'organizer'], ['description' => 'Event Organizer']);
        $memberRole = Role::firstOrCreate(['name' => 'member'], ['description' => 'Registered Member']);

        $defaultPassword = Hash::make('password');

        // 2. Reuse or create Organizer & Member accounts (all members can be participants OR approved event_staff)
        $organizer = User::firstOrCreate(
            ['email' => 'organizer@tarumt.edu.my'],
            [
                'role_id' => $organizerRole->id,
                'university_id' => 'ORG1001',
                'full_name' => 'Demo Organizer',
                'password' => $defaultPassword,
                'phone' => '016-2233445',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        $student1 = User::firstOrCreate(
            ['email' => 'student1@tarumt.edu.my'],
            [
                'role_id' => $memberRole->id,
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
                'role_id' => $memberRole->id,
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
                'role_id' => $memberRole->id,
                'university_id' => '24WMR01003',
                'full_name' => 'Priya Nair',
                'password' => $defaultPassword,
                'phone' => '017-8877665',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        // Staff helpers (role = 'member', approved in Module 4's event_staff table!)
        $staff1 = User::firstOrCreate(
            ['email' => 'staff@tarumt.edu.my'],
            [
                'role_id' => $memberRole->id,
                'university_id' => 'STF0000001',
                'full_name' => 'Demo Staff',
                'password' => $defaultPassword,
                'phone' => '012-9988776',
                'faculty' => 'FOCS',
                'status' => 'active',
            ]
        );

        $staff2 = User::firstOrCreate(
            ['email' => 'staff2@tarumt.edu.my'],
            [
                'role_id' => $memberRole->id,
                'university_id' => 'STF0000002',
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

        // 4. Seed Completed Events for Module 5 Evaluation (Module 4 already seeds published upcoming events!)
        $event1 = Event::firstOrCreate(
            ['title' => 'TAR UMT Full-Stack Web Security Workshop 2026'],
            [
                'organizer_id' => $organizer->id,
                'category_id' => $workshopCat->id,
                'description' => 'Completed hands-on workshop covering OWASP Top 10, Laravel Sanctum security, and REST API design for FOCS students.',
                'max_capacity' => 80,
                'registration_deadline' => now()->subDays(5),
                'status' => 'completed',
                'published_at' => now()->subDays(14),
            ]
        );

        EventSchedule::firstOrCreate(
            ['event_id' => $event1->id, 'session_title' => 'Main Workshop Session'],
            [
                'start_datetime' => now()->subDays(2)->setTime(2, 0),
                'end_datetime' => now()->subDays(2)->setTime(5, 0),
            ]
        );

        $event2 = Event::firstOrCreate(
            ['title' => 'AI & Cloud Career Readiness Seminar'],
            [
                'organizer_id' => $organizer->id,
                'category_id' => $seminarCat->id,
                'description' => 'Completed industry seminar — no feedback form created yet so the Organizer can demo creating one.',
                'max_capacity' => 150,
                'registration_deadline' => now()->subDays(3),
                'status' => 'completed',
                'published_at' => now()->subDays(10),
            ]
        );

        EventSchedule::firstOrCreate(
            ['event_id' => $event2->id, 'session_title' => 'Seminar Session'],
            [
                'start_datetime' => now()->subDay()->setTime(6, 0),
                'end_datetime' => now()->subDay()->setTime(8, 0),
            ]
        );

        // 5. Seed Participant Registrations & Attendance Logs on Completed Events
        foreach ([$student1, $student2, $student3] as $index => $participant) {
            $reg1 = EventRegistration::firstOrCreate(
                ['event_id' => $event1->id, 'user_id' => $participant->id],
                [
                    'qr_token' => 'QR-M5-EVT1-USR' . $participant->id . '-' . ($index + 101),
                    'status' => 'registered',
                    'registered_at' => now()->subDays(7),
                ]
            );

            AttendanceLog::firstOrCreate(
                ['registration_id' => $reg1->id, 'schedule_id' => null],
                [
                    'checked_in_by' => $staff1->id,
                    'check_in_method' => 'qr_scan',
                    'checked_in_at' => now()->subDays(2),
                ]
            );

            EventRegistration::firstOrCreate(
                ['event_id' => $event2->id, 'user_id' => $participant->id],
                [
                    'qr_token' => 'QR-M5-EVT2-USR' . $participant->id . '-' . ($index + 201),
                    'status' => 'registered',
                    'registered_at' => now()->subDays(4),
                ]
            );
        }

        // 6. Seed Approved Event Staff (Module 4 event_staff table) for staff1 & staff2 on Event 1 & Event 2
        //    plus Module 4's upcoming published event so staff2 can also see the post-event lock!
        $publishedEvent = Event::where('status', 'published')->first();
        if (Schema::hasTable('event_staff')) {
            $staffEvents = array_filter([$event1, $event2, $publishedEvent]);
            foreach ($staffEvents as $evt) {
                foreach ([$staff1, $staff2] as $staffMember) {
                    DB::table('event_staff')->updateOrInsert(
                        ['event_id' => $evt->id, 'user_id' => $staffMember->id],
                        [
                            'status' => 'approved',
                            'message' => 'Approved event staff assisting with registration desk and QR check-in.',
                            'decided_by' => $organizer->id,
                            'decided_at' => now()->subDays(5),
                            'created_at' => now()->subDays(6),
                            'updated_at' => now()->subDays(5),
                        ]
                    );
                }
            }
        }

        // 7. Seed Feedback Form + Participant Event Questions + Staff Organizer Questions for Event 1
        $form1 = FeedbackForm::firstOrCreate(
            ['event_id' => $event1->id],
            [
                'title' => 'Post-Event Feedback & Organizer Evaluation: Web Security Workshop',
                'description' => 'Event participants evaluate the event; approved event staff evaluate the organizer.',
                'is_open' => true,
                'closes_at' => now()->addDays(14),
            ]
        );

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

        // Also seed a form on Module 4's published Workshop so users can see the post-event lock in action!
        $publishedEvent = Event::where('status', 'published')->first();
        if ($publishedEvent) {
            $pubForm = FeedbackForm::firstOrCreate(
                ['event_id' => $publishedEvent->id],
                [
                    'title' => "Post-Event Evaluation: {$publishedEvent->title}",
                    'description' => 'Prepared in advance — locked until the event is marked completed.',
                    'is_open' => true,
                    'closes_at' => now()->addDays(30),
                ]
            );
            FeedbackQuestion::firstOrCreate(
                ['form_id' => $pubForm->id, 'display_order' => 1],
                [
                    'target_type' => 'event',
                    'question_text' => 'How satisfied were you with the overall workshop experience?',
                    'question_type' => 'rating',
                    'is_required' => true,
                ]
            );
        }

        // 8. Seed Initial Submissions (2 Participant Event Feedbacks + 1 Approved Staff Organizer Evaluation)
        //    student3@tarumt.edu.my and staff2@tarumt.edu.my have NOT submitted yet for live demo!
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
                'comments' => 'Organizer handled venue booking, registration desk briefing, and speaker coordination professionally.',
                'submitted_at' => now()->subHours(5),
            ]);
            FeedbackAnswer::create(['submission_id' => $sub3->id, 'question_id' => $q5->id, 'rating_value' => 4]);
            FeedbackAnswer::create(['submission_id' => $sub3->id, 'question_id' => $q6->id, 'answer_text' => 'Meets Expectations']);
            FeedbackAnswer::create(['submission_id' => $sub3->id, 'question_id' => $q7->id, 'answer_text' => 'Complete projector and Wi-Fi rehearsal 30 minutes before doors open.']);
            $sub3->load(['form.event', 'user']);
            $subject->recordSubmissionEvent($sub3, 'submitted');
        }

        $this->command?->info('Module 5 seeded: student1-3@tarumt.edu.my (participants), staff@tarumt.edu.my & staff2@tarumt.edu.my (approved event staff), password: password');
    }
}
