<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Function: 2. Feedback Question Management
 * Rules:
 *   - Organizers can ONLY view, create, edit, reorder, and delete Event Feedback ('event') questions.
 *   - Organizer Evaluation ('organizer') questions are fixed and managed by Administrators ONLY.
 */

namespace App\Http\Controllers\Feedback;

use App\Http\Controllers\Controller;
use App\Http\Requests\Feedback\StoreFeedbackQuestionRequest;
use App\Models\FeedbackForm;
use App\Models\FeedbackQuestion;
use App\Services\Feedback\DefaultOrganizerQuestionsService;
use App\Services\Feedback\FeedbackAuthorizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FeedbackQuestionController extends Controller
{
    public function __construct(
        private readonly FeedbackAuthorizationService $authService,
        private readonly DefaultOrganizerQuestionsService $defaultOrganizerQuestions
    ) {
    }

    /**
     * List questions for a feedback form (Organizers only see 'event' questions; Admins see all).
     */
    public function index(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('questions')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()?->loadMissing('role');
        $roleName = strtolower((string) ($user?->role?->name ?? ''));
        $questions = $form->questions;

        if ($roleName === 'organizer') {
            $questions = $questions->filter(fn ($q) => ($q->target_type ?? 'event') === 'event')->values();
        }

        return response()->json([
            'status' => 'success',
            'data' => $questions,
        ]);
    }

    /**
     * Add a new question to a feedback form.
     * Organizers may only add Event Feedback ('event') questions; only Admins may add 'organizer' questions.
     */
    public function store(StoreFeedbackQuestionRequest $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if (!$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only the event organizer or an admin can add questions.',
            ], 403);
        }

        $validated = $request->validated();
        $isAdmin = $this->authService->isAdmin($user);
        $targetType = $validated['target_type'] ?? ($isAdmin ? 'organizer' : 'event');

        if (!$isAdmin && $targetType === 'organizer') {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Organizer Evaluation questions are fixed and managed by administrators only.',
            ], 403);
        }

        if ($isAdmin && $targetType !== 'organizer') {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Administrators can only manage Organizer Evaluation questions.',
            ], 403);
        }

        $nextOrder = ((int) FeedbackQuestion::where('form_id', $form->id)
            ->where('target_type', $targetType)
            ->max('display_order')) + 1;

        if ($targetType === 'organizer' && $nextOrder < 100) {
            $nextOrder = 100;
        }

        $question = FeedbackQuestion::create([
            'form_id' => $form->id,
            'target_type' => $targetType,
            'question_text' => $validated['question_text'],
            'question_type' => $validated['question_type'],
            'options_json' => $validated['question_type'] === 'multiple_choice'
                ? ($validated['options_json'] ?? [])
                : null,
            'is_required' => $validated['is_required'] ?? true,
            'display_order' => $validated['display_order'] ?? $nextOrder,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Feedback question added successfully.',
            'data' => $question,
        ], 201);
    }

    /**
     * Update an existing feedback question.
     * Organizers cannot modify Organizer Evaluation ('organizer') questions or change a question's target to 'organizer'.
     */
    public function update(StoreFeedbackQuestionRequest $request, int $questionId): JsonResponse
    {
        $question = FeedbackQuestion::with('form.event')->find($questionId);
        if (!$question) {
            return response()->json(['status' => 'error', 'message' => 'Feedback question not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if (!$this->authService->canManageEventFeedback($user, $question->form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: You are not authorized to update this question.',
            ], 403);
        }

        $isAdmin = $this->authService->isAdmin($user);
        $validated = $request->validated();
        $requestedTarget = $validated['target_type'] ?? ($question->target_type ?? 'event');

        if (!$isAdmin && (($question->target_type ?? 'event') === 'organizer' || $requestedTarget === 'organizer')) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Organizer Evaluation questions are fixed and managed by administrators only.',
            ], 403);
        }

        if ($isAdmin && (($question->target_type ?? 'event') !== 'organizer' || $requestedTarget !== 'organizer')) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Administrators can only edit Organizer Evaluation questions.',
            ], 403);
        }

        $question->update([
            'target_type' => $isAdmin ? 'organizer' : 'event',
            'question_text' => $validated['question_text'],
            'question_type' => $validated['question_type'],
            'options_json' => $validated['question_type'] === 'multiple_choice'
                ? ($validated['options_json'] ?? [])
                : null,
            'is_required' => $validated['is_required'] ?? $question->is_required,
            'display_order' => $validated['display_order'] ?? $question->display_order,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Feedback question updated successfully.',
            'data' => $question->fresh(),
        ]);
    }

    /**
     * Reorder questions within a feedback form.
     * Organizers can only reorder 'event' questions; Admins can reorder all.
     */
    public function reorder(Request $request, int $formId): JsonResponse
    {
        $form = FeedbackForm::with('event')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if (!$this->authService->canManageEventFeedback($user, $form->event)) {
            return response()->json(['status' => 'error', 'message' => 'Forbidden.'], 403);
        }

        $validated = $request->validate([
            'ordered_ids' => ['required', 'array', 'min:1'],
            'ordered_ids.*' => ['required', 'integer', 'distinct'],
        ]);

        $isAdmin = $this->authService->isAdmin($user);

        DB::transaction(function () use ($form, $validated, $isAdmin) {
            foreach ($validated['ordered_ids'] as $index => $questionId) {
                $q = FeedbackQuestion::where('form_id', $form->id)
                    ->where('id', $questionId)
                    ->where('target_type', $isAdmin ? 'organizer' : 'event');
                $q->update(['display_order' => ($isAdmin ? 100 : 1) + $index]);
            }
        });

        $questions = $form->fresh()->questions
            ->filter(fn ($q) => ($q->target_type ?? 'event') === ($isAdmin ? 'organizer' : 'event'))
            ->values();

        return response()->json([
            'status' => 'success',
            'message' => 'Question order updated.',
            'data' => $questions,
        ]);
    }

    /**
     * Delete a feedback question.
     * Organizers cannot delete fixed Organizer Evaluation ('organizer') questions.
     */
    public function destroy(Request $request, int $questionId): JsonResponse
    {
        $question = FeedbackQuestion::with('form.event')->find($questionId);
        if (!$question) {
            return response()->json(['status' => 'error', 'message' => 'Feedback question not found.'], 404);
        }

        $user = $request->user()->loadMissing('role');
        if (!$this->authService->canManageEventFeedback($user, $question->form->event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: You are not authorized to delete this question.',
            ], 403);
        }

        $isAdmin = $this->authService->isAdmin($user);

        if (!$isAdmin && ($question->target_type ?? 'event') === 'organizer') {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Organizer Evaluation questions are fixed and managed by administrators only.',
            ], 403);
        }

        if ($isAdmin && ($question->target_type ?? 'event') !== 'organizer') {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Administrators can only delete Organizer Evaluation questions.',
            ], 403);
        }

        $question->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'Feedback question deleted successfully.',
        ]);
    }

    /**
     * Admin-only: Save this form's Organizer Evaluation questions as the system-wide default
     * and synchronize them to all other feedback forms.
     */
    public function syncOrganizerDefaults(Request $request, int $formId): JsonResponse
    {
        $user = $request->user()->loadMissing('role');
        if (!$this->authService->isAdmin($user)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden: Only administrators can update the default Organizer Evaluation questions.',
            ], 403);
        }

        $form = FeedbackForm::find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        $summary = $this->defaultOrganizerQuestions->saveTemplateFromFormAndSync($form);

        return response()->json([
            'status' => 'success',
            'message' => "Saved {$summary['template_count']} default Organizer Evaluation question(s) and synced to {$summary['synced_forms']} other form(s).",
            'data' => $summary,
        ]);
    }
}
