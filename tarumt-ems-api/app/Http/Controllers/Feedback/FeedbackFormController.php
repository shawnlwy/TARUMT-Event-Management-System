<?php

/**
 * Author: Liew Je Yi
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Manages event feedback forms (list, create, update, open/close, QR link,
 *              post-event reflection notes, and reminders for pending attendees).
 */

namespace App\Http\Controllers\Feedback;

use App\Http\Controllers\Controller;
use App\Http\Requests\Feedback\StoreFeedbackFormRequest;
use App\Http\Requests\Feedback\UpdateFeedbackFormRequest;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\FeedbackForm;
use App\Models\FeedbackQuestion;
use App\Models\FeedbackSubmission;
use App\Models\User;
use App\Services\Feedback\DefaultOrganizerQuestionsService;
use App\Services\Feedback\FeedbackAuthorizationService;
use App\Services\Integration\Module4AttendanceClient;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;

class FeedbackFormController extends Controller
{
    public function __construct(
        private readonly FeedbackAuthorizationService $authService,
        private readonly DefaultOrganizerQuestionsService $defaultOrganizerQuestions,
        private readonly Module4AttendanceClient $module4Client
    ) {
    }

    /**
     * Standard fixed Organizer Evaluation questions automatically attached to every new form (Admin-managed only).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function defaultOrganizerQuestions(): array
    {
        return [
            [
                'question_text' => 'How effectively did the organizer manage event planning, schedule, and venue coordination?',
                'question_type' => 'rating',
                'options_json' => null,
                'is_required' => true,
            ],
            [
                'question_text' => "How would you rate the organizer's compliance with TAR UMT procedures and safety guidelines?",
                'question_type' => 'multiple_choice',
                'options_json' => ['Exceeds Expectations', 'Meets Expectations', 'Needs Minor Improvement', 'Unsatisfactory'],
                'is_required' => true,
            ],
            [
                'question_text' => 'Staff remarks and recommendations for the organizer:',
                'question_type' => 'text',
                'options_json' => null,
                'is_required' => false,
            ],
        ];
    }

    /**
     * Filter questions visible on a form according to the user's role:
     * - Organizer: sees Event Feedback ('event') questions only (Organizer Evaluation questions are Admin-managed).
     * - Admin & Members: sees full question list (submission panel filters per participant/staff role).
     */
    private function filterQuestionsForRole(FeedbackForm $form, ?\App\Models\User $user): void
    {
        $roleName = strtolower((string) ($user?->role?->name ?? ''));
        if ($roleName === 'organizer') {
            $filtered = $form->questions
                ->filter(fn ($q) => ($q->target_type ?? 'event') === 'event')
                ->values();
            $form->setRelation('questions', $filtered);
        }
    }

    /**
     * List ONLY the events relevant to the authenticated user:
     * - Admin: all events
     * - Organizer: only events they organize
     * - Member: only events where they are registered as a participant OR approved as event staff
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $user?->loadMissing('role');
        $roleName = strtolower((string) ($user?->role?->name ?? ''));

        $query = Event::query()
            ->with([
                'category:id,name',
                'organizer:id,university_id,full_name',
                'schedules' => fn ($q) => $q->orderBy('start_datetime'),
                'feedbackForm.questions',
            ]);

        if ($roleName === 'organizer') {
            // Own events, plus every edition of a series this organizer owns.
            $query->where(fn ($q) => $q
                ->where('organizer_id', $user->id)
                ->orWhereHas('series', fn ($s) => $s->where('owner_id', $user->id)));
        } elseif ($roleName !== 'admin') {
            $registeredEventIds = EventRegistration::query()
                ->where('user_id', $user->id)
                ->where('status', 'registered')
                ->pluck('event_id');

            $staffEventIds = Schema::hasTable('event_staff')
                ? DB::table('event_staff')
                    ->where('user_id', $user->id)
                    ->where('status', 'approved')
                    ->pluck('event_id')
                : collect();

            $involvedIds = $registeredEventIds->merge($staffEventIds)->unique()->values();
            $query->whereIn('id', $involvedIds);
        }

        $events = $query->orderByDesc('id')->get();

        $data = $events->map(function (Event $event) use ($user) {
            $form = $event->feedbackForm;
            $stats = null;
            $hasSubmitted = false;
            $eligibility = ['eligible' => false, 'attended' => false, 'reason' => null];

            if ($user) {
                $eligibility = $this->authService->checkSubmissionEligibility($user, $event);
            }

            $isAdminUser = $user ? $this->authService->isAdmin($user) : false;

            // Auto-provision the default Organizer Evaluation form (with the 3 fixed Admin-managed questions)
            // for Admins on all events and for approved Event Staff on ended events.
            if (!$form && ($isAdminUser || (!empty($eligibility['is_event_staff']) && !empty($eligibility['event_ended'])))) {
                $form = $this->defaultOrganizerQuestions->ensureFormForEvent($event, false);
            }

            if ($form) {
                // Ensure every existing form has the fixed default Organizer Evaluation questions
                $this->defaultOrganizerQuestions->ensureAttached($form);
                $form->load('questions');

                $isExpired = $form->closes_at !== null && now()->greaterThanOrEqualTo($form->closes_at);
                $form->setAttribute('is_expired', $isExpired);
                $form->setAttribute('is_effectively_open', (bool) $form->is_open && !$isExpired);
                $this->filterQuestionsForRole($form, $user);

                $isAdmin = $user ? $this->authService->isAdmin($user) : false;

                $eventAgg = FeedbackSubmission::query()
                    ->where('form_id', $form->id)
                    ->where('evaluation_type', 'event')
                    ->selectRaw('COUNT(*) as total_responses, AVG(overall_rating) as average_rating')
                    ->first();

                if ($isAdmin) {
                    $agg = FeedbackSubmission::query()
                        ->where('form_id', $form->id)
                        ->selectRaw('COUNT(*) as total_responses, AVG(overall_rating) as average_rating')
                        ->first();
                    $orgAgg = FeedbackSubmission::query()
                        ->where('form_id', $form->id)
                        ->where('evaluation_type', 'organizer')
                        ->selectRaw('COUNT(*) as total_responses, AVG(overall_rating) as average_rating')
                        ->first();

                    $stats = [
                        'total_responses' => (int) ($agg->total_responses ?? 0),
                        'average_rating' => $agg->average_rating !== null ? round((float) $agg->average_rating, 2) : 0.0,
                        'event_responses' => (int) ($eventAgg->total_responses ?? 0),
                        'event_average' => $eventAgg->average_rating !== null ? round((float) $eventAgg->average_rating, 2) : 0.0,
                        'organizer_responses' => (int) ($orgAgg->total_responses ?? 0),
                        'organizer_average' => $orgAgg->average_rating !== null ? round((float) $orgAgg->average_rating, 2) : 0.0,
                    ];
                } else {
                    $stats = [
                        'total_responses' => (int) ($eventAgg->total_responses ?? 0),
                        'average_rating' => $eventAgg->average_rating !== null ? round((float) $eventAgg->average_rating, 2) : 0.0,
                        'event_responses' => (int) ($eventAgg->total_responses ?? 0),
                        'event_average' => $eventAgg->average_rating !== null ? round((float) $eventAgg->average_rating, 2) : 0.0,
                    ];
                }

                if ($user) {
                    $hasSubmitted = FeedbackSubmission::query()
                        ->where('form_id', $form->id)
                        ->where('user_id', $user->id)
                        ->exists();
                }
            }

            $firstSchedule = $event->schedules->first();
            $lastSchedule = $event->schedules->last();
            $eventDate = $firstSchedule?->start_datetime ?? $event->published_at ?? $event->created_at;

            return [
                'event' => [
                    'id' => $event->id,
                    'title' => $event->title,
                    'description' => $event->description,
                    'status' => $event->status,
                    'category' => $event->category?->name,
                    'organizer_id' => $event->organizer_id,
                    'organizer_name' => $event->organizer?->full_name,
                    'start_datetime' => $firstSchedule?->start_datetime?->toIso8601String(),
                    'end_datetime' => $lastSchedule?->end_datetime?->toIso8601String(),
                    'event_date' => $eventDate?->toIso8601String(),
                ],
                'can_manage' => $user ? $this->authService->canManageEventFeedback($user, $event) : false,
                'has_submitted' => $hasSubmitted,
                'eligibility' => $eligibility,
                'feedback_form' => $form,
                'rating_stats' => $stats,
            ];
        })->sortByDesc(fn ($item) => $item['event']['event_date'] ?? '')->values();

        return response()->json([
            'status' => 'success',
            'data' => $data,
        ]);
    }

    /**
     * Show a single feedback form with its ordered questions and event info.
     */
    public function show(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with([
            'event.category:id,name',
            'event.organizer:id,university_id,full_name',
            'questions',
        ])->find($formId);

        if (!$form) {
            return response()->json([
                'status' => 'error',
                'message' => 'Feedback form not found.',
            ], 404);
        }

        $user = $request->user();
        $user?->loadMissing('role');

        if ($user && !$this->authService->isInvolvedInEvent($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: You are not registered as a participant or approved as staff for this event.',
            ], 403);
        }

        $isExpired = $form->closes_at !== null && now()->greaterThanOrEqualTo($form->closes_at);
        $form->setAttribute('is_expired', $isExpired);
        $form->setAttribute('is_effectively_open', (bool) $form->is_open && !$isExpired);
        $this->filterQuestionsForRole($form, $user);

        return response()->json([
            'status' => 'success',
            'data' => [
                'form' => $form,
                'can_manage' => $user ? $this->authService->canManageEventFeedback($user, $form->event) : false,
                'has_submitted' => $user
                    ? FeedbackSubmission::where('form_id', $form->id)->where('user_id', $user->id)->exists()
                    : false,
                'eligibility' => $user
                    ? $this->authService->checkSubmissionEligibility($user, $form->event)
                    : null,
            ],
        ]);
    }

    /**
     * Create a feedback form for an event (Event Organizer only).
     */
    public function store(StoreFeedbackFormRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $event = Event::findOrFail($validated['event_id']);
        $user = $request->user()->loadMissing('role');

        if ($this->authService->isAdmin($user) || !$this->authService->canManageEventFeedback($user, $event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer can create an Event Feedback form.',
            ], 403);
        }

        $closesAt = !empty($validated['closes_at'])
            ? Carbon::parse($validated['closes_at'])->utc()
            : null;

        $form = FeedbackForm::create([
            'event_id' => $validated['event_id'],
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'is_open' => $validated['is_open'] ?? true,
            'closes_at' => $closesAt,
        ]);

        // Automatically attach the current fixed Organizer Evaluation questions (Admin-managed)
        $this->defaultOrganizerQuestions->ensureAttached($form);

        $form->load('questions');
        $this->filterQuestionsForRole($form, $user);

        return response()->json([
            'status' => 'success',
            'message' => 'Feedback form created successfully.',
            'data' => $form,
        ], 201);
    }

    /**
     * Update an existing feedback form (Event Organizer only).
     */
    public function update(UpdateFeedbackFormRequest $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if ($this->authService->isAdmin($user) || !$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer can update Event Feedback form settings.',
            ], 403);
        }

        $validated = $request->validated();
        if (array_key_exists('closes_at', $validated)) {
            $validated['closes_at'] = !empty($validated['closes_at'])
                ? Carbon::parse($validated['closes_at'])->utc()
                : null;
        }
        $form->update($validated);

        return response()->json([
            'status' => 'success',
            'message' => 'Feedback form updated successfully.',
            'data' => $form->fresh()->load('questions'),
        ]);
    }

    /**
     * Toggle whether a feedback form is open or closed (Event Organizer only).
     */
    public function toggleStatus(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if ($this->authService->isAdmin($user) || !$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer can open or close the Event Feedback form.',
            ], 403);
        }

        $form->is_open = !$form->is_open;
        $form->save();

        return response()->json([
            'status' => 'success',
            'message' => $form->is_open ? 'Feedback form is now open.' : 'Feedback form is now closed.',
            'data' => $form,
        ]);
    }

    /**
     * Delete a feedback form (Event Organizer only).
     */
    public function destroy(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if ($this->authService->isAdmin($user) || !$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer can delete the Event Feedback form.',
            ], 403);
        }

        $form->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'Feedback form deleted successfully.',
        ]);
    }

    /**
     * Generate a shareable SVG QR Code & direct feedback link for an event (Event Organizer ONLY).
     * Reuses BaconQrCode installed in the project so checked-in participants can scan directly to /events/{id}/feedback.
     */
    public function qrCode(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if ($this->authService->isAdmin($user) || !$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer can generate the shareable feedback QR code.',
            ], 403);
        }

        $frontendBase = rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/');
        $shareUrl = "{$frontendBase}/events/{$form->event_id}/feedback";

        $renderer = new ImageRenderer(
            new RendererStyle(220, 2),
            new SvgImageBackEnd()
        );
        $writer = new Writer($renderer);
        $qrSvg = $writer->writeString($shareUrl);

        return response()->json([
            'status' => 'success',
            'data' => [
                'form_id' => $form->id,
                'event_id' => $form->event_id,
                'event_title' => $form->event?->title,
                'share_url' => $shareUrl,
                'qr_svg' => $qrSvg,
            ],
        ]);
    }

    /**
     * Save Organizer / Admin post-event reflection notes & action plan for the official evaluation report.
     */
    public function updateReflection(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if (!$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer or an admin can update reflection notes.',
            ], 403);
        }

        $validated = $request->validate([
            'reflection_notes' => ['nullable', 'string', 'max:3000'],
        ]);

        $cleanNotes = isset($validated['reflection_notes'])
            ? trim(strip_tags((string) $validated['reflection_notes']))
            : null;

        $form->reflection_notes = $cleanNotes !== '' ? $cleanNotes : null;
        $form->save();

        return response()->json([
            'status' => 'success',
            'message' => 'Post-event reflection notes saved successfully.',
            'data' => [
                'form_id' => $form->id,
                'reflection_notes' => $form->reflection_notes,
            ],
        ]);
    }

    /**
     * Send reminder emails to checked-in attendees who have not submitted feedback yet.
     * Gets the attendee list from Module 4's API first, or falls back to local database records
     * if Module 4 is offline. Only the event organizer or admin can run this, with a 1-minute cooldown.
     */
    public function sendReminders(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event.organizer')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if (!$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer or an admin can send feedback reminders.',
            ], 403);
        }

        $isExpired = $form->closes_at !== null && now()->greaterThanOrEqualTo($form->closes_at);
        if (!$form->is_open || $isExpired) {
            return response()->json([
                'status' => 'error',
                'message' => 'Cannot send reminders because this feedback form is closed or past its deadline.',
            ], 422);
        }

        // Wait 1 minute between reminder sends on the same form so attendees aren't spammed
        $cooldownKey = "feedback_reminder_cooldown_{$form->id}";
        if (Cache::has($cooldownKey)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Reminders were just sent for this event. Please wait 1 minute before sending again.',
            ], 429);
        }

        // Get checked-in attendee IDs from Module 4's API (or fall back to local records)
        $remoteAttendees = $this->module4Client->getEventAttendees((int) $form->event_id);
        if ($remoteAttendees !== null) {
            $attendeeIds = $remoteAttendees['attendee_user_ids'];
            $attendeesSource = 'module4_rest_api';
        } else {
            $attendeeIds = EventRegistration::query()
                ->where('event_id', $form->event_id)
                ->where('status', 'registered')
                ->whereHas('attendanceLogs')
                ->pluck('user_id')
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values()
                ->all();
            $attendeesSource = 'local_fallback';
        }

        // Remove attendees who already submitted feedback for this event
        $submittedIds = FeedbackSubmission::query()
            ->where('form_id', $form->id)
            ->where('evaluation_type', 'event')
            ->pluck('user_id')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->all();

        $pendingIds = array_values(array_diff($attendeeIds, $submittedIds));

        if (empty($pendingIds)) {
            return response()->json([
                'status' => 'success',
                'message' => 'All QR-checked-in attendees have already submitted feedback — no reminders needed.',
                'data' => [
                    'form_id' => $form->id,
                    'pending_count' => 0,
                    'emails_sent' => 0,
                    'logged_fallback' => 0,
                    'attendees_source' => $attendeesSource,
                    'reminded_names' => [],
                ],
            ]);
        }

        // Look up names and emails of active pending attendees
        $recipients = User::query()
            ->whereIn('id', $pendingIds)
            ->where('status', 'active')
            ->whereNotNull('email')
            ->get(['id', 'full_name', 'email']);

        $frontendBase = rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/');
        $feedbackUrl = "{$frontendBase}/events/{$form->event_id}/feedback";
        $eventTitle = $form->event?->title ?? "Event #{$form->event_id}";
        $organizerName = $form->event?->organizer?->full_name ?? 'Event Organizer';
        $deadlineLine = $form->closes_at
            ? 'Please submit your feedback before ' . $form->closes_at->timezone('Asia/Kuala_Lumpur')->format('d M Y, h:i A') . ' (MYT).'
            : 'The feedback form is currently open.';

        $emailsSent = 0;
        $loggedFallback = 0;
        $remindedNames = [];

        foreach ($recipients as $recipient) {
            $remindedNames[] = $recipient->full_name;
            $subject = "[TAR UMT EMS] Reminder: Share Your Feedback for {$eventTitle}";

            $safeRecipient = e($recipient->full_name);
            $safeEventTitle = e($eventTitle);
            $safeFeedbackUrl = e($feedbackUrl);
            $safeDeadline = e($deadlineLine);
            $safeOrganizer = e($organizerName);

            $htmlBody = "<div style=\"font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #222;\">"
                . "<p>Hi {$safeRecipient},</p>"
                . "<p>Thank you for attending <strong>&ldquo;{$safeEventTitle}&rdquo;</strong>!<br>"
                . "Your QR attendance is verified.<br>"
                . "We would appreciate 2 minutes of your time to share your event feedback and rating:</p>"
                . "<p>Direct Feedback Link: <a href=\"{$safeFeedbackUrl}\">{$safeFeedbackUrl}</a></p>"
                . "<p>{$safeDeadline}</p>"
                . "<p>You can also choose to submit your feedback anonymously.</p>"
                . "<p>&mdash; TAR UMT Event Management System<br>{$safeOrganizer}</p>"
                . "</div>";

            try {
                Mail::html($htmlBody, function ($message) use ($recipient, $subject) {
                    $message->to($recipient->email)->subject($subject);
                });
                $emailsSent++;
            } catch (\Throwable $e) {
                $loggedFallback++;
                Log::warning('Module 5 feedback reminder email failed; logged fallback', [
                    'form_id' => $form->id,
                    'event_id' => $form->event_id,
                    'recipient_id' => $recipient->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $summaryRecord = [
            'sent_at' => now()->toIso8601String(),
            'sent_by' => $user->full_name,
            'pending_count' => $recipients->count(),
            'emails_sent' => $emailsSent,
            'logged_fallback' => $loggedFallback,
            'attendees_source' => $attendeesSource,
        ];

        Cache::put($cooldownKey, true, now()->addSeconds(60));
        Cache::put("feedback_last_reminder_{$form->id}", $summaryRecord, now()->addDays(14));

        Log::info('Module 5 feedback reminders dispatched', array_merge(['form_id' => $form->id, 'event_id' => $form->event_id], $summaryRecord));

        $sourceLabel = $attendeesSource === 'module4_rest_api' ? 'via Module 4 REST API' : 'via local attendance records';
        $messageText = $emailsSent > 0
            ? "Feedback reminder sent to {$emailsSent} pending attendee(s) ({$sourceLabel})."
            : "Reminder queued/logged for {$loggedFallback} pending attendee(s) ({$sourceLabel}).";

        return response()->json([
            'status' => 'success',
            'message' => $messageText,
            'data' => array_merge($summaryRecord, [
                'form_id' => $form->id,
                'reminded_names' => $remindedNames,
            ]),
        ]);
    }
}
