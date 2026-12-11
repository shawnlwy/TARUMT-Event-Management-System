<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 6. Feedback Analysis, 7. Feedback Statistics & Visualization, 8. Evaluation Report Generation
 * Description: Exposes analytics, downloadable CSV evaluation reports, and an inter-module rating Web Service.
 */

namespace App\Http\Controllers\Feedback;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\FeedbackForm;
use App\Models\FeedbackSubmission;
use App\Services\Feedback\FeedbackAnalyticsService;
use App\Services\Feedback\FeedbackAuthorizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;

class FeedbackAnalyticsController extends Controller
{
    public function __construct(
        private readonly FeedbackAnalyticsService $analyticsService,
        private readonly FeedbackAuthorizationService $authService
    ) {
    }

    /**
     * Return full feedback statistics, rating distribution, question breakdown, and observer activity.
     */
    public function show(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if (!$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer or an admin can view evaluation analytics.',
            ], 403);
        }

        $isAdmin = $this->authService->isAdmin($user);
        $analytics = $this->analyticsService->buildFormAnalytics($form, $isAdmin);

        return response()->json([
            'status' => 'success',
            'data' => $analytics,
        ]);
    }

    /**
     * Export a complete Evaluation Report as a downloadable CSV file (with CSV-injection protection).
     */
    public function exportCsv(Request $request, int $formId): Response|JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if (!$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer or an admin can export evaluation reports.',
            ], 403);
        }

        $isAdmin = $this->authService->isAdmin($user);
        $csv = $this->analyticsService->buildEvaluationCsv($form, $isAdmin);
        $filename = "tarumt_ems_evaluation_report_event_{$form->event_id}.csv";

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * Inter-Module REST Web Service Endpoint (e.g. consumed by Module 2 Event Listing).
     * Returns standardized JSON rating summary for any event without exposing personal participant data.
     */
    public function eventRatingSummaryWebService(int $eventId): JsonResponse
    {
        $event = Event::with(['category:id,name', 'feedbackForm'])->find($eventId);
        if (!$event) {
            return response()->json([
                'service' => 'TARUMT-EMS-Feedback-WebService',
                'version' => '1.0',
                'status' => 'error',
                'message' => 'Event not found.',
            ], 404);
        }

        $form = $event->feedbackForm;
        if (!$form) {
            return response()->json([
                'service' => 'TARUMT-EMS-Feedback-WebService',
                'version' => '1.0',
                'status' => 'success',
                'data' => [
                    'event_id' => $event->id,
                    'event_title' => $event->title,
                    'has_feedback_form' => false,
                    'average_rating' => 0.0,
                    'total_responses' => 0,
                    'rating_distribution' => [],
                ],
            ]);
        }

        $cached = Cache::get("event_rating_stats_{$event->id}");
        $submissions = FeedbackSubmission::where('form_id', $form->id)->get(['overall_rating', 'evaluation_type']);
        $total = $submissions->count();
        $avg = $total > 0 ? round((float) $submissions->avg('overall_rating'), 2) : 0.0;

        $eventSubs = $submissions->where('evaluation_type', 'event');
        $organizerSubs = $submissions->where('evaluation_type', 'organizer');

        $distribution = [];
        for ($s = 5; $s >= 1; $s--) {
            $distribution[(string) $s] = $submissions->where('overall_rating', $s)->count();
        }

        return response()->json([
            'service' => 'TARUMT-EMS-Feedback-WebService',
            'version' => '1.1',
            'status' => 'success',
            'data' => [
                'event_id' => $event->id,
                'event_title' => $event->title,
                'event_status' => $event->status,
                'category' => $event->category?->name,
                'has_feedback_form' => true,
                'form_id' => $form->id,
                'is_open' => $form->is_open,
                'average_rating' => $avg,
                'total_responses' => $total,
                'event_feedback' => [
                    'average_rating' => $eventSubs->count() > 0 ? round((float) $eventSubs->avg('overall_rating'), 2) : 0.0,
                    'total_responses' => $eventSubs->count(),
                ],
                'organizer_evaluation' => [
                    'average_rating' => $organizerSubs->count() > 0 ? round((float) $organizerSubs->avg('overall_rating'), 2) : 0.0,
                    'total_responses' => $organizerSubs->count(),
                ],
                'rating_distribution' => $distribution,
                'observer_cache_synced' => $cached !== null,
                'observer_last_updated' => $cached['updated_at'] ?? null,
            ],
        ]);
    }
}
