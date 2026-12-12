<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 3. Feedback Submission, 4. Event Rating Management, 5. Feedback Response Management
 * Enhancements:
 *   - Supports Anonymous Feedback (is_anonymous) while keeping user_id for QR/duplicate integrity.
 *   - Allows members to edit their own feedback/evaluation while open, notifying all 4 Observers ('updated').
 *   - Wires all 4 Concrete Observers: RatingStatisticsObserver, LowRatingAlertObserver,
 *     EvaluationAuditObserver, and EmailAlertObserver.
 */

namespace App\Http\Controllers\Feedback;

use App\Http\Controllers\Controller;
use App\Http\Requests\Feedback\StoreFeedbackSubmissionRequest;
use App\Models\FeedbackAnswer;
use App\Models\FeedbackForm;
use App\Models\FeedbackSubmission;
use App\Patterns\Observer\EmailAlertObserver;
use App\Patterns\Observer\EvaluationAuditObserver;
use App\Patterns\Observer\FeedbackSubmissionSubject;
use App\Patterns\Observer\LowRatingAlertObserver;
use App\Patterns\Observer\RatingStatisticsObserver;
use App\Services\Feedback\FeedbackAuthorizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class FeedbackSubmissionController extends Controller
{
    public function __construct(private readonly FeedbackAuthorizationService $authService)
    {
    }

    /**
     * Create and wire the Observer Pattern Subject with all 4 Concrete Observers.
     */
    private function createSubmissionSubject(): FeedbackSubmissionSubject
    {
        $subject = new FeedbackSubmissionSubject();
        $subject->attach(new RatingStatisticsObserver());
        $subject->attach(new LowRatingAlertObserver(2));
        $subject->attach(new EvaluationAuditObserver());
        $subject->attach(new EmailAlertObserver(2));

        return $subject;
    }

    /**
     * Validate submitted per-question answers against the form's questions for the user's evaluation_type.
     *
     * @return array{errors: array<string, array<int, string>>, applicableQuestions: Collection, submittedAnswers: Collection}
     */
    private function validateAnswersForForm(FeedbackForm $form, string $evaluationType, array $validated): array
    {
        $submittedAnswers = collect($validated['answers'] ?? [])->keyBy('question_id');
        $applicableQuestions = $form->questions
            ->filter(fn ($q) => ($q->target_type ?? 'event') === $evaluationType)
            ->keyBy('id');

        $errors = [];
        foreach ($submittedAnswers as $questionId => $ans) {
            if (!$applicableQuestions->has($questionId)) {
                $errors["answers.{$questionId}"] = [
                    "Question #{$questionId} does not belong to the {$evaluationType} evaluation section of this form.",
                ];
                continue;
            }

            $question = $applicableQuestions->get($questionId);
            if ($question->question_type === 'rating') {
                $ratingVal = $ans['rating_value'] ?? null;
                if ($ratingVal !== null && ((int) $ratingVal < 1 || (int) $ratingVal > 5)) {
                    $errors["answers.{$questionId}"] = ['Rating value must be between 1 and 5.'];
                }
            } elseif ($question->question_type === 'multiple_choice') {
                $textVal = $ans['answer_text'] ?? null;
                $allowedOptions = is_array($question->options_json) ? $question->options_json : [];
                if ($textVal !== null && $textVal !== '' && !in_array($textVal, $allowedOptions, true)) {
                    $errors["answers.{$questionId}"] = ['Selected option is invalid for this question.'];
                }
            }
        }

        foreach ($applicableQuestions as $question) {
            if (!$question->is_required) {
                continue;
            }
            $ans = $submittedAnswers->get($question->id);
            $hasValue = match ($question->question_type) {
                'rating' => isset($ans['rating_value']) && $ans['rating_value'] !== null,
                default => isset($ans['answer_text']) && trim((string) $ans['answer_text']) !== '',
            };
            if (!$hasValue) {
                $errors["question_{$question->id}"] = ["Question \"{$question->question_text}\" is required."];
            }
        }

        return [
            'errors' => $errors,
            'applicableQuestions' => $applicableQuestions,
            'submittedAnswers' => $submittedAnswers,
        ];
    }

    /**
     * Submit feedback & evaluation for an event.
     */
    public function store(StoreFeedbackSubmissionRequest $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with(['event', 'questions'])->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');

        $eligibility = $this->authService->checkSubmissionEligibility($user, $form->event);
        if (!$eligibility['eligible']) {
            return response()->json([
                'status' => 'error',
                'message' => $eligibility['reason'],
            ], 403);
        }

        $evaluationType = $eligibility['evaluation_type'];

        if ($evaluationType === 'event') {
            if (!$form->is_open) {
                return response()->json(['status' => 'error', 'message' => 'This feedback form is currently closed.'], 403);
            }
            if ($form->closes_at !== null && now()->greaterThanOrEqualTo($form->closes_at)) {
                return response()->json(['status' => 'error', 'message' => 'The submission deadline for this feedback form has passed.'], 403);
            }
        }

        $alreadySubmitted = FeedbackSubmission::where('form_id', $form->id)
            ->where('user_id', $user->id)
            ->exists();

        if ($alreadySubmitted) {
            return response()->json([
                'status' => 'error',
                'message' => 'You have already submitted your feedback/evaluation for this event. You can edit your existing submission below.',
            ], 409);
        }

        $validated = $request->validated();
        $check = $this->validateAnswersForForm($form, $evaluationType, $validated);
        if (!empty($check['errors'])) {
            return response()->json([
                'status' => 'error',
                'message' => 'Please complete all required questions with valid answers.',
                'errors' => $check['errors'],
            ], 422);
        }

        $submission = DB::transaction(function () use ($form, $user, $evaluationType, $validated, $check) {
            $sub = FeedbackSubmission::create([
                'form_id' => $form->id,
                'user_id' => $user->id,
                'evaluation_type' => $evaluationType,
                'is_anonymous' => (bool) ($validated['is_anonymous'] ?? false),
                'overall_rating' => (int) $validated['overall_rating'],
                'comments' => $validated['comments'] ?? null,
                'submitted_at' => now(),
            ]);

            foreach ($check['submittedAnswers'] as $questionId => $ans) {
                $question = $check['applicableQuestions']->get($questionId);
                FeedbackAnswer::create([
                    'submission_id' => $sub->id,
                    'question_id' => $question->id,
                    'rating_value' => $question->question_type === 'rating' ? ($ans['rating_value'] ?? null) : null,
                    'answer_text' => $question->question_type !== 'rating' ? ($ans['answer_text'] ?? null) : null,
                ]);
            }

            return $sub;
        });

        $submission->load(['form.event.organizer', 'user:id,university_id,full_name,faculty,role_id', 'user.role:id,name', 'answers.question']);

        $subject = $this->createSubmissionSubject();
        $observerResults = $subject->recordSubmissionEvent($submission, 'submitted');

        $successLabel = $evaluationType === 'organizer'
            ? 'Thank you! Your staff evaluation for the event organizer has been submitted.'
            : 'Thank you! Your participant feedback for the event has been submitted.';

        return response()->json([
            'status' => 'success',
            'message' => $successLabel,
            'data' => [
                'submission' => $submission,
                'observer_notifications' => $observerResults,
            ],
        ], 201);
    }

    /**
     * Allow a member to edit their own submitted feedback/evaluation while the form is still editable.
     * Fires all 4 Observers with action = 'updated'.
     */
    public function update(StoreFeedbackSubmissionRequest $request, int $submissionId): JsonResponse
    {
        $submission = FeedbackSubmission::with(['form.event.organizer', 'form.questions', 'user'])->find($submissionId);
        if (!$submission) {
            return response()->json(['status' => 'error', 'message' => 'Submission not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if ((int) $submission->user_id !== (int) $user->id) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: You can only edit your own submitted feedback.',
            ], 403);
        }

        $form = $submission->form;
        $evaluationType = $submission->evaluation_type ?? 'event';

        if ($evaluationType === 'event') {
            if (!$form->is_open) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'This feedback form is closed, so responses can no longer be edited.',
                ], 403);
            }
            if ($form->closes_at !== null && now()->greaterThanOrEqualTo($form->closes_at)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'The submission deadline has passed, so responses can no longer be edited.',
                ], 403);
            }
        }

        $validated = $request->validated();
        $check = $this->validateAnswersForForm($form, $evaluationType, $validated);
        if (!empty($check['errors'])) {
            return response()->json([
                'status' => 'error',
                'message' => 'Please complete all required questions with valid answers.',
                'errors' => $check['errors'],
            ], 422);
        }

        DB::transaction(function () use ($submission, $validated, $check) {
            $submission->update([
                'overall_rating' => (int) $validated['overall_rating'],
                'comments' => $validated['comments'] ?? null,
                'is_anonymous' => (bool) ($validated['is_anonymous'] ?? $submission->is_anonymous),
                'updated_at' => now(),
            ]);

            FeedbackAnswer::where('submission_id', $submission->id)->delete();

            foreach ($check['submittedAnswers'] as $questionId => $ans) {
                $question = $check['applicableQuestions']->get($questionId);
                FeedbackAnswer::create([
                    'submission_id' => $submission->id,
                    'question_id' => $question->id,
                    'rating_value' => $question->question_type === 'rating' ? ($ans['rating_value'] ?? null) : null,
                    'answer_text' => $question->question_type !== 'rating' ? ($ans['answer_text'] ?? null) : null,
                ]);
            }
        });

        $submission->refresh()->load(['form.event.organizer', 'user:id,university_id,full_name,faculty,role_id', 'user.role:id,name', 'answers.question']);

        $subject = $this->createSubmissionSubject();
        $observerResults = $subject->recordSubmissionEvent($submission, 'updated');

        return response()->json([
            'status' => 'success',
            'message' => 'Your feedback has been updated and statistics were automatically recalculated.',
            'data' => [
                'submission' => $submission,
                'observer_notifications' => $observerResults,
            ],
        ]);
    }

    /**
     * List feedback responses for a form (Organizer sees Event Feedback only; Admin sees both).
     * Masks reviewer identity on anonymous submissions for non-Admin viewers.
     */
    public function index(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if (!$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer or an admin can review event evaluations.',
            ], 403);
        }

        $isAdmin = $this->authService->isAdmin($user);

        $query = FeedbackSubmission::query()
            ->where('form_id', $form->id)
            ->with(['user:id,university_id,full_name,faculty,role_id', 'user.role:id,name', 'answers.question']);

        if (!$isAdmin) {
            $query->where('evaluation_type', 'event');
        } elseif ($request->filled('evaluation_type')) {
            $evalType = (string) $request->query('evaluation_type');
            if (in_array($evalType, ['event', 'organizer'], true)) {
                $query->where('evaluation_type', $evalType);
            }
        }

        if ($request->filled('rating')) {
            $rating = (int) $request->query('rating');
            if ($rating >= 1 && $rating <= 5) {
                $query->where('overall_rating', $rating);
            }
        }

        if ($request->filled('search')) {
            $keyword = trim((string) $request->query('search'));
            $query->where(function ($q) use ($keyword, $isAdmin) {
                $q->where('comments', 'like', "%{$keyword}%")
                    ->orWhere(function ($nonAnon) use ($keyword, $isAdmin) {
                        if (!$isAdmin) {
                            $nonAnon->where('is_anonymous', false);
                        }
                        $nonAnon->whereHas('user', function ($uq) use ($keyword) {
                            $uq->where('full_name', 'like', "%{$keyword}%")
                                ->orWhere('university_id', 'like', "%{$keyword}%");
                        });
                    });
            });
        }

        $responses = $query->orderByDesc('submitted_at')->get()->map(function (FeedbackSubmission $sub) use ($isAdmin) {
            $arr = $sub->toArray();
            if ($sub->is_anonymous && !$isAdmin) {
                $arr['user_id'] = null;
                $arr['user'] = [
                    'id' => null,
                    'university_id' => 'Anonymous',
                    'full_name' => ($sub->evaluation_type ?? 'event') === 'organizer'
                        ? 'Anonymous Staff'
                        : 'Anonymous Participant',
                    'faculty' => '—',
                    'role' => ['name' => 'member'],
                ];
            }
            return $arr;
        });

        return response()->json([
            'status' => 'success',
            'data' => $responses,
        ]);
    }

    /**
     * View the authenticated member's own feedback/evaluation submissions (with editability flags & form questions).
     */
    public function mySubmissions(Request $request): JsonResponse
    {
        $submissions = FeedbackSubmission::query()
            ->where('user_id', $request->user()->id)
            ->with([
                'form.event:id,title,status,organizer_id',
                'form.event.organizer:id,full_name',
                'form.questions',
                'answers.question',
            ])
            ->orderByDesc('submitted_at')
            ->get()
            ->map(function (FeedbackSubmission $sub) {
                $form = $sub->form;
                $evalType = $sub->evaluation_type ?? 'event';
                $expired = $form && $form->closes_at !== null && now()->greaterThanOrEqualTo($form->closes_at);
                $isEditable = $evalType === 'organizer'
                    ? true
                    : (bool) ($form && $form->is_open && !$expired);

                $arr = $sub->toArray();
                $arr['is_editable'] = $isEditable;
                return $arr;
            });

        return response()->json([
            'status' => 'success',
            'data' => $submissions,
        ]);
    }

    /**
     * Delete a feedback submission (Admin or submission owner) and notify all 4 Observers.
     */
    public function destroy(Request $request, int $submissionId): JsonResponse
    {
        $submission = FeedbackSubmission::with(['form.event.organizer', 'user'])->find($submissionId);
        if (!$submission) {
            return response()->json(['status' => 'error', 'message' => 'Submission not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        $isOwner = (int) $submission->user_id === (int) $user->id;
        $isAdmin = $this->authService->isAdmin($user);

        if (!$isOwner && !$isAdmin) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Organizers can review feedback but cannot delete participant or staff evaluations.',
            ], 403);
        }

        $snapshot = clone $submission;
        $snapshot->setRelation('form', $submission->form);
        $snapshot->setRelation('user', $submission->user);

        $submission->delete();

        $subject = $this->createSubmissionSubject();
        $observerResults = $subject->recordSubmissionEvent($snapshot, 'deleted');

        return response()->json([
            'status' => 'success',
            'message' => 'Feedback response deleted and statistics recalculated.',
            'observer_notifications' => $observerResults,
        ]);
    }
}
