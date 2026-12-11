<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Pattern: Observer Pattern (Concrete Observer 1 - Rating Statistics)
 * Description: Recalculates and caches overall, Participant Event Feedback, and Staff Organizer Evaluation stats.
 */

namespace App\Patterns\Observer;

use App\Models\FeedbackSubmission;
use Illuminate\Support\Facades\Cache;

class RatingStatisticsObserver implements FeedbackObserverInterface
{
    public function getName(): string
    {
        return 'RatingStatisticsObserver';
    }

    public function update(FeedbackSubjectInterface $subject, array $payload): array
    {
        $form = $payload['form'] ?? null;
        if (!$form) {
            return ['status' => 'skipped', 'reason' => 'Missing feedback form context'];
        }

        $all = FeedbackSubmission::query()
            ->where('form_id', $form->id)
            ->selectRaw('COUNT(*) as total_responses, AVG(overall_rating) as average_rating, MIN(overall_rating) as min_rating, MAX(overall_rating) as max_rating')
            ->first();

        $eventOnly = FeedbackSubmission::query()
            ->where('form_id', $form->id)
            ->where('evaluation_type', 'event')
            ->selectRaw('COUNT(*) as total_responses, AVG(overall_rating) as average_rating')
            ->first();

        $organizerOnly = FeedbackSubmission::query()
            ->where('form_id', $form->id)
            ->where('evaluation_type', 'organizer')
            ->selectRaw('COUNT(*) as total_responses, AVG(overall_rating) as average_rating')
            ->first();

        $summary = [
            'event_id' => $form->event_id,
            'form_id' => $form->id,
            'total_responses' => (int) ($all->total_responses ?? 0),
            'average_rating' => $all->average_rating !== null ? round((float) $all->average_rating, 2) : 0.0,
            'min_rating' => $all->min_rating !== null ? (int) $all->min_rating : null,
            'max_rating' => $all->max_rating !== null ? (int) $all->max_rating : null,
            'event_feedback' => [
                'total_responses' => (int) ($eventOnly->total_responses ?? 0),
                'average_rating' => $eventOnly->average_rating !== null ? round((float) $eventOnly->average_rating, 2) : 0.0,
            ],
            'organizer_evaluation' => [
                'total_responses' => (int) ($organizerOnly->total_responses ?? 0),
                'average_rating' => $organizerOnly->average_rating !== null ? round((float) $organizerOnly->average_rating, 2) : 0.0,
            ],
            'updated_at' => now()->toIso8601String(),
        ];

        Cache::put("event_rating_stats_{$form->event_id}", $summary, now()->addHours(12));
        Cache::forget("event_evaluation_report_{$form->id}");

        return [
            'status' => 'recalculated',
            'summary' => $summary,
        ];
    }
}
