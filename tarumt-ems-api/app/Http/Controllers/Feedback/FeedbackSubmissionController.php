<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Functions: 3. Feedback Submission, 4. Event Rating Management, 5. Feedback Response Management
 * Rules:
 *   - Allowed only AFTER event is completed (status === 'completed').
 *   - Student (Participant) submits Event Feedback ('event').
 *   - Staff submits Organizer Evaluation ('organizer').
 *   - Organizer cannot submit feedback (403); can only manage & review their event's feedback.
 * Pattern: Uses Observer Pattern (FeedbackSubmissionSubject + 3 Concrete Observers).
 */

namespace App\Http\Controllers\Feedback;

use App\Http\Controllers\Controller;
use App\Http\Requests\Feedback\StoreFeedbackSubmissionRequest;
use App\Models\FeedbackAnswer;
use App\Models\FeedbackForm;
use App\Models\FeedbackSubmission;
use App\Patterns\Observer\EvaluationAuditObserver;
use App\Patterns\Observer\FeedbackSubmissionSubject;
use App\Patterns\Observer\LowRatingAlertObserver;
use App\Patterns\Observer\RatingStatisticsObserver;
use App\Services\Feedback\FeedbackAuthorizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FeedbackSubmissionController extends Controller
{
    public function __construct(private readonly FeedbackAuthorizationService $authService)
    {
    }

    /**
     * Create and wire the Observer Pattern Subject with its Concrete Observers.
     */
    private function createSubmissionSubject(): FeedbackSubmissionSubject
    {
        $subject = new FeedbackSubmissionSubject();
        $subject->attach(new RatingStatisticsObserver());
        $subject->attach(new LowRatingAlertObserver(2));
        $subject->attach(new EvaluationAuditObserver());

        return $subject;
    }

    /**
     * Submit feedback & evaluation for a completed event.
     * Role determines evaluation_type ('event' for participants, 'organizer' for staff); organizers are forbidden.
     */
    public function store(StoreFeedbackSubmissionRequest $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with(['event', 'questions'])->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');

        // 1. Enforce role rule (organizers/admins blocked) + post-event completion + participant eligibility
        $eligibility = $this->authService->checkSubmissionEligibility($user, $form->event);
        if (!$eligibility['eligible']) {
            return response()->json([
                'status' => 'error',
                'message' => $eligibility['reason'],
            ], 403);
        }

        $evaluationType = $eligibility['evaluation_type']; // 'event' or 'organizer'

        // 2. Check form open status & deadline ONLY for Participant Event Feedback ('event').
        //    Staff Organizer Evaluation ('organizer') is governed by event completion + approved staff status,
        //    so an Organizer cannot block staff from evaluating them by closing or expiring their Event Feedback form.
        if ($evaluationType === 'event') {
            if (!$form->is_open) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'This feedback form is currently closed.',
                ], 403);
            }

            if ($form->closes_at !== null && now()->greaterThanOrEqualTo($form->closes_at)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'The submission deadline for this feedback form has passed.',
                ], 403);
            }
        }

        // 3. Prevent duplicate submissions (mirrors DB unique constraint uq_form_user_sub)
        $alreadySubmitted = FeedbackSubmission::where('form_id', $form->id)
            ->where('user_id', $user->id)
            ->exists();

        if ($alreadySubmitted) {
            return response()->json([
                'status' => 'error',
                'message' => 'You have already submitted your feedback/evaluation for this event.',
            ], 409);
        }

        $validated = $request->validated();
        $submittedAnswers = collect($validated['answers'] ?? [])->keyBy('question_id');

        // Filter questions to ONLY those matching this member's evaluation_type ('event' vs 'organizer')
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

        // Ensure all required questions for this role's target_type are answered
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

        if (!empty($errors)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Please complete all required questions with valid answers.',
                'errors' => $errors,
            ], 422);
        }

        // Save submission & answers atomically
        $submission = DB::transaction(function () use ($form, $user, $evaluationType, $validated, $submittedAnswers, $applicableQuestions) {
            $sub = FeedbackSubmission::create([
                'form_id' => $form->id,
                'user_id' => $user->id,
                'evaluation_type' => $evaluationType,
                'overall_rating' => (int) $validated['overall_rating'],
                'comments' => $validated['comments'] ?? null,
                'submitted_at' => now(),
            ]);

            foreach ($submittedAnswers as $questionId => $ans) {
                $question = $applicableQuestions->get($questionId);
                FeedbackAnswer::create([
                    'submission_id' => $sub->id,
                    'question_id' => $question->id,
                    'rating_value' => $question->question_type === 'rating'
                        ? ($ans['rating_value'] ?? null)
                        : null,
                    'answer_text' => $question->question_type !== 'rating'
                        ? ($ans['answer_text'] ?? null)
                        : null,
                ]);
            }

            return $sub;
        });

        $submission->load(['form.event', 'user:id,university_id,full_name,faculty,role_id', 'user.role:id,name', 'answers.question']);

        // Notify all Observers (RatingStatisticsObserver, LowRatingAlertObserver, EvaluationAuditObserver)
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
     * List all feedback & evaluation responses for a form (Organizer of the event or Admin only).
     * Supports filtering by evaluation_type ('event' | 'organizer'), rating (1-5), and search keyword.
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

        // Organizers may ONLY view Participant Event Feedback ('event'); Admins may view both 'event' and 'organizer'.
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
            $query->where(function ($q) use ($keyword) {
                $q->where('comments', 'like', "%{$keyword}%")
                    ->orWhereHas('user', function ($uq) use ($keyword) {
                        $uq->where('full_name', 'like', "%{$keyword}%")
                            ->orWhere('university_id', 'like', "%{$keyword}%");
                    });
            });
        }

        $responses = $query->orderByDesc('submitted_at')->get();

        return response()->json([
            'status' => 'success',
            'data' => $responses,
        ]);
    }

    /**
     * View the authenticated member's own feedback/evaluation submissions.
     */
    public function mySubmissions(Request $request): JsonResponse
    {
        $submissions = FeedbackSubmission::query()
            ->where('user_id', $request->user()->id)
            ->with(['form.event:id,title,status,organizer_id', 'form.event.organizer:id,full_name', 'answers.question'])
            ->orderByDesc('submitted_at')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $submissions,
        ]);
    }

    /**
     * Delete a feedback submission (Admin or submission owner) and notify observers to refresh stats.
     */
    public function destroy(Request $request, int $submissionId): JsonResponse
    {
        $submission = FeedbackSubmission::with(['form.event', 'user'])->find($submissionId);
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
