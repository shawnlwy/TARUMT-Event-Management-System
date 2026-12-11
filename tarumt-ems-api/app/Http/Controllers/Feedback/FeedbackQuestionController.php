<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Function: 2. Feedback Question Management
 * Description: Manages adding, updating, reordering, and deleting feedback form questions.
 */

namespace App\Http\Controllers\Feedback;

use App\Http\Controllers\Controller;
use App\Http\Requests\Feedback\StoreFeedbackQuestionRequest;
use App\Models\FeedbackForm;
use App\Models\FeedbackQuestion;
use App\Services\Feedback\FeedbackAuthorizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FeedbackQuestionController extends Controller
{
    public function __construct(private readonly FeedbackAuthorizationService $authService)
    {
    }

    /**
     * List all questions for a given feedback form in display order.
     */
    public function index(int $formId): JsonResponse
    {
        $form = FeedbackForm::with('questions')->find($formId);
        if (!$form) {
            return response()->json(['status' => 'error', 'message' => 'Feedback form not found.'], 404);
        }

        return response()->json([
            'status' => 'success',
            'data' => $form->questions,
        ]);
    }

    /**
     * Add a new question to a feedback form.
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
        $nextOrder = ((int) FeedbackQuestion::where('form_id', $form->id)->max('display_order')) + 1;

        $question = FeedbackQuestion::create([
            'form_id' => $form->id,
            'target_type' => $validated['target_type'] ?? 'event',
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

        $validated = $request->validated();
        $question->update([
            'target_type' => $validated['target_type'] ?? ($question->target_type ?? 'event'),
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

        DB::transaction(function () use ($form, $validated) {
            foreach ($validated['ordered_ids'] as $index => $questionId) {
                FeedbackQuestion::where('form_id', $form->id)
                    ->where('id', $questionId)
                    ->update(['display_order' => $index + 1]);
            }
        });

        return response()->json([
            'status' => 'success',
            'message' => 'Question order updated.',
            'data' => $form->fresh()->questions,
        ]);
    }

    /**
     * Delete a feedback question.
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

        $question->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'Feedback question deleted successfully.',
        ]);
    }
}
