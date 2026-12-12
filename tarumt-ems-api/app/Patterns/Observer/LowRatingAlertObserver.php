<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Pattern: Observer Pattern (Concrete Observer 2 - Low-Rating Alert Notification)
 * Description: Monitors submitted overall ratings and raises organizer alerts for low ratings (<= 2).
 */

namespace App\Patterns\Observer;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class LowRatingAlertObserver implements FeedbackObserverInterface
{
    private int $lowRatingThreshold;

    public function __construct(int $lowRatingThreshold = 2)
    {
        $this->lowRatingThreshold = $lowRatingThreshold;
    }

    public function getName(): string
    {
        return 'LowRatingAlertObserver';
    }

    public function update(FeedbackSubjectInterface $subject, array $payload): array
    {
        $submission = $payload['submission'] ?? null;
        $form = $payload['form'] ?? null;
        $event = $payload['event'] ?? null;
        $action = $payload['action'] ?? 'submitted';

        if (!$submission || !$form || $action === 'deleted') {
            return ['status' => 'skipped', 'reason' => 'No active submission to evaluate'];
        }

        if ((int) $submission->overall_rating > $this->lowRatingThreshold) {
            return [
                'status' => 'normal_rating',
                'alert_raised' => false,
                'rating' => (int) $submission->overall_rating,
            ];
        }

        $evalType = $submission->evaluation_type ?? 'event';
        $alert = [
            'id' => uniqid('alert_', true),
            'form_id' => $form->id,
            'event_id' => $form->event_id,
            'event_title' => $event?->title ?? 'Unknown Event',
            'submission_id' => $submission->id,
            'evaluation_type' => $evalType,
            'evaluation_label' => $evalType === 'organizer' ? 'Staff Organizer Evaluation' : 'Participant Event Feedback',
            'overall_rating' => (int) $submission->overall_rating,
            'comments_preview' => mb_substr((string) ($submission->comments ?? ''), 0, 140),
            'organizer_id' => $event?->organizer_id,
            'created_at' => now()->toIso8601String(),
        ];

        $cacheKey = "feedback_low_rating_alerts_{$form->id}";
        $alerts = Cache::get($cacheKey, []);
        array_unshift($alerts, $alert);
        Cache::put($cacheKey, array_slice($alerts, 0, 20), now()->addDays(7));

        Log::warning('Low event feedback rating alert raised for organizer', $alert);

        return [
            'status' => 'alert_raised',
            'alert_raised' => true,
            'threshold' => $this->lowRatingThreshold,
            'alert' => $alert,
        ];
    }
}
