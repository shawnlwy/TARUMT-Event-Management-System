<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Function: Automated verification of Inter-Module REST Web Service consumption (Module 5 -> Module 4)
 *           and exposure (Module 5 -> GET /api/webservices/events/{eventId}/rating-summary).
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventCategory;
use App\Models\FeedbackForm;
use App\Models\FeedbackSubmission;
use App\Models\Role;
use App\Models\User;
use App\Services\Feedback\FeedbackAnalyticsService;
use App\Services\Feedback\FeedbackAuthorizationService;
use App\Services\Integration\Module4AttendanceClient;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class Module5WebServiceIntegrationTest extends TestCase
{
    use DatabaseTransactions;

    private const TEST_SERVICE_KEY = 'm5-to-m4-integration-test-key-0123456789abcdef';

    private User $organizer;
    private User $student;
    private Event $event;
    private FeedbackForm $form;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'integration.inbound_keys.module5' => self::TEST_SERVICE_KEY,
            'integration.module4_service.base_url' => 'http://127.0.0.1:8001',
            'integration.module4_service.key' => self::TEST_SERVICE_KEY,
            'integration.module4_service.timeout' => 2,
        ]);

        $organizerRole = Role::firstOrCreate(['name' => 'organizer'], ['description' => 'Event Organizer']);
        $memberRole = Role::firstOrCreate(['name' => 'member'], ['description' => 'Registered Member']);

        $this->organizer = User::create([
            'role_id' => $organizerRole->id,
            'university_id' => 'ORG9991',
            'full_name' => 'Test Organizer',
            'email' => 'org.m5test@tarumt.edu.my',
            'password' => Hash::make('password'),
            'status' => 'active',
        ]);

        $this->student = User::create([
            'role_id' => $memberRole->id,
            'university_id' => '24WMR9991',
            'full_name' => 'Test Student',
            'email' => 'student.m5test@tarumt.edu.my',
            'password' => Hash::make('password'),
            'status' => 'active',
        ]);

        $category = EventCategory::firstOrCreate(['name' => 'Workshop'], ['description' => 'Technical workshops']);

        $this->event = Event::create([
            'organizer_id' => $this->organizer->id,
            'category_id' => $category->id,
            'title' => 'Inter-Module API Integration Workshop',
            'description' => 'Testing Module 5 -> Module 4 REST Web Services',
            'max_capacity' => 60,
            'status' => 'completed',
            'published_at' => now()->subDays(5),
        ]);

        $this->form = FeedbackForm::create([
            'event_id' => $this->event->id,
            'title' => 'Workshop Feedback Form',
            'is_open' => true,
            'closes_at' => now()->addDays(7),
        ]);
    }

    public function test_module5_consumes_module4_attendance_api_for_qr_eligibility(): void
    {
        Http::fake([
            "http://127.0.0.1:8001/api/integration/v1/events/{$this->event->id}/attendance/{$this->student->id}" => Http::response([
                'event_id' => $this->event->id,
                'user_id' => $this->student->id,
                'registration_status' => 'registered',
                'attended' => true,
                'sessions_attended' => 2,
                'session_count' => 2,
            ], 200),
        ]);

        $authService = new FeedbackAuthorizationService(new Module4AttendanceClient());
        $eligibility = $authService->checkSubmissionEligibility($this->student, $this->event);

        $this->assertTrue($eligibility['eligible']);
        $this->assertTrue($eligibility['attended']);
        $this->assertSame(2, $eligibility['sessions_attended']);
        $this->assertSame('module4_rest_api', $eligibility['attendance_source']);

        Http::assertSent(function ($request) {
            return $request->url() === "http://127.0.0.1:8001/api/integration/v1/events/{$this->event->id}/attendance/{$this->student->id}"
                && $request->hasHeader('X-Service-Key', self::TEST_SERVICE_KEY)
                && $request->hasHeader('X-Calling-Module', 'module5-feedback')
                && $request->hasHeader('X-Request-ID');
        });
    }

    public function test_module5_blocks_submission_when_module4_api_reports_not_checked_in(): void
    {
        Http::fake([
            "http://127.0.0.1:8001/api/integration/v1/events/{$this->event->id}/attendance/{$this->student->id}" => Http::response([
                'event_id' => $this->event->id,
                'user_id' => $this->student->id,
                'registration_status' => 'registered',
                'attended' => false,
                'sessions_attended' => 0,
                'session_count' => 1,
            ], 200),
        ]);

        $authService = new FeedbackAuthorizationService(new Module4AttendanceClient());
        $eligibility = $authService->checkSubmissionEligibility($this->student, $this->event);

        $this->assertFalse($eligibility['eligible']);
        $this->assertFalse($eligibility['attended']);
        $this->assertSame('module4_rest_api', $eligibility['attendance_source']);
    }

    public function test_module5_consumes_module4_summary_and_attendees_api_for_analytics(): void
    {
        Http::fake([
            "http://127.0.0.1:8001/api/integration/v1/events/{$this->event->id}/summary" => Http::response([
                'event_id' => $this->event->id,
                'max_capacity' => 60,
                'registered' => 25,
                'waitlisted' => 0,
                'cancelled' => 1,
                'attended' => 20,
                'attendance_rate' => 80.0,
            ], 200),
            "http://127.0.0.1:8001/api/integration/v1/events/{$this->event->id}/attendees" => Http::response([
                'event_id' => $this->event->id,
                'session_count' => 1,
                'event_ended' => true,
                'attendees' => [
                    ['user_id' => 9001, 'sessions_attended' => 1],
                    ['user_id' => 9002, 'sessions_attended' => 1],
                    ['user_id' => 9003, 'sessions_attended' => 1],
                ],
            ], 200),
        ]);

        $analyticsService = new FeedbackAnalyticsService(new Module4AttendanceClient());
        $result = $analyticsService->buildFormAnalytics($this->form, false);

        $this->assertSame(25, $result['summary']['registered_participants']);
        $this->assertSame(20, $result['summary']['attended_participants']);
        $this->assertSame(3, $result['summary']['pending_feedback_count']);
        $this->assertSame('module4_rest_api', $result['integration']['module4_summary_source']);
        $this->assertSame('module4_rest_api', $result['integration']['module4_attendees_source']);
    }

    public function test_module5_falls_back_gracefully_when_module4_api_is_unreachable(): void
    {
        Http::fake(function () {
            throw new ConnectionException('Connection refused');
        });

        $authService = new FeedbackAuthorizationService(new Module4AttendanceClient());
        $eligibility = $authService->checkSubmissionEligibility($this->student, $this->event);

        $this->assertSame('local_fallback', $eligibility['attendance_source']);
    }

    public function test_module4_integration_endpoint_accepts_module5_service_key_and_rejects_invalid_key(): void
    {
        $this->getJson("/api/integration/v1/events/{$this->event->id}/summary")
            ->assertStatus(401);

        $this->withHeader('X-Service-Key', self::TEST_SERVICE_KEY)
            ->getJson("/api/integration/v1/events/{$this->event->id}/summary")
            ->assertOk()
            ->assertJsonStructure(['event_id', 'registered', 'attended', 'attendance_rate']);
    }

    public function test_module5_exposed_rating_summary_webservice_returns_json(): void
    {
        $this->getJson("/api/webservices/events/{$this->event->id}/rating-summary")
            ->assertOk()
            ->assertJsonStructure([
                'service',
                'status',
                'data' => ['event_id', 'average_rating', 'total_responses', 'rating_distribution'],
            ]);
    }

    public function test_organizer_can_send_reminders_to_pending_attendees_via_module4_api(): void
    {
        $memberRole = Role::firstOrCreate(['name' => 'member']);
        $alreadySubmittedStudent = User::create([
            'role_id' => $memberRole->id,
            'university_id' => '24WMR9992',
            'full_name' => 'Already Submitted Student',
            'email' => 'submitted.m5test@tarumt.edu.my',
            'password' => Hash::make('password'),
            'status' => 'active',
        ]);

        FeedbackSubmission::create([
            'form_id' => $this->form->id,
            'user_id' => $alreadySubmittedStudent->id,
            'evaluation_type' => 'event',
            'overall_rating' => 5,
            'comments' => 'Already submitted!',
            'submitted_at' => now(),
        ]);

        Cache::forget("feedback_reminder_cooldown_{$this->form->id}");
        Cache::forget("feedback_last_reminder_{$this->form->id}");

        Http::fake([
            "http://127.0.0.1:8001/api/integration/v1/events/{$this->event->id}/attendees" => Http::response([
                'event_id' => $this->event->id,
                'session_count' => 1,
                'event_ended' => true,
                'attendees' => [
                    ['user_id' => $alreadySubmittedStudent->id, 'sessions_attended' => 1],
                    ['user_id' => $this->student->id, 'sessions_attended' => 1],
                ],
            ], 200),
        ]);

        // Non-organizer member must be blocked with 403
        $this->actingAs($this->student, 'sanctum')
            ->postJson("/api/feedback/forms/{$this->form->id}/send-reminders")
            ->assertStatus(403);

        // Owning organizer succeeds and reminds ONLY the pending attendee ($this->student)
        $response = $this->actingAs($this->organizer, 'sanctum')
            ->postJson("/api/feedback/forms/{$this->form->id}/send-reminders")
            ->assertOk()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.attendees_source', 'module4_rest_api')
            ->assertJsonPath('data.pending_count', 1)
            ->assertJsonPath('data.reminded_names', [$this->student->full_name]);

        $this->assertGreaterThanOrEqual(1, $response->json('data.emails_sent') + $response->json('data.logged_fallback'));

        // Immediate second click hits 60s anti-spam cooldown (429)
        $this->actingAs($this->organizer, 'sanctum')
            ->postJson("/api/feedback/forms/{$this->form->id}/send-reminders")
            ->assertStatus(429);

        Cache::forget("feedback_reminder_cooldown_{$this->form->id}");
        Cache::forget("feedback_last_reminder_{$this->form->id}");
    }
}
