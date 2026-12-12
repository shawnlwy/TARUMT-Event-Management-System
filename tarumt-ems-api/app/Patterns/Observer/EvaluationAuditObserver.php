<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Pattern: Observer Pattern (Concrete Observer 3 - Evaluation Audit Log)
 * Description: Records an audit trail entry for every feedback submission lifecycle event.
 */

namespace App\Patterns\Observer;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class EvaluationAuditObserver implements FeedbackObserverInterface
{
    public function getName(): string
    {
        return 'EvaluationAuditObserver';
    }

    public function update(FeedbackSubjectInterface $subject, array $payload): array
    {
        $submission = $payload['submission'] ?? null;
        $form = $payload['form'] ?? null;
        $user = $payload['user'] ?? null;
        $action = $payload['action'] ?? 'submitted';

        if (!$submission || !$form) {
            return ['status' => 'skipped'];
        }

        $evalType = $submission->evaluation_type ?? 'event';
        $displayName = $submission->is_anonymous
            ? ($evalType === 'organizer' ? 'Anonymous Staff' : 'Anonymous Participant')
            : ($user?->full_name ?? "User #{$submission->user_id}");

        $entry = [
            'action' => $action,
            'evaluation_type' => $evalType,
            'is_anonymous' => (bool) ($submission->is_anonymous ?? false),
            'form_id' => $form->id,
            'event_id' => $form->event_id,
            'submission_id' => $submission->id,
            'user_id' => $submission->is_anonymous ? null : $submission->user_id,
            'user_name' => $displayName,
            'overall_rating' => (int) $submission->overall_rating,
            'timestamp' => $payload['triggered_at'] ?? now()->toIso8601String(),
        ];

        Log::info('Module 5 feedback evaluation audit event', $entry);

        $cacheKey = "feedback_audit_log_{$form->id}";
        $entries = Cache::get($cacheKey, []);
        array_unshift($entries, $entry);
        Cache::put($cacheKey, array_slice($entries, 0, 30), now()->addDays(7));

        return [
            'status' => 'logged',
            'entry' => $entry,
        ];
    }
}
