<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Aggregates overall, Participant Event Feedback, and Staff Organizer Evaluation
 *              statistics, question breakdowns, response rates, and safe CSV evaluation reports.
 */

namespace App\Services\Feedback;

use App\Models\AttendanceLog;
use App\Models\EventRegistration;
use App\Models\FeedbackAnswer;
use App\Models\FeedbackForm;
use App\Models\FeedbackSubmission;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

class FeedbackAnalyticsService
{
    /**
     * Compute rating metrics & satisfaction band for a collection of submissions.
     *
     * @return array<string, mixed>
     */
    private function summarizeSubset(Collection $subset): array
    {
        $total = $subset->count();
        $avg = $total > 0 ? round((float) $subset->avg('overall_rating'), 2) : 0.0;

        $distribution = [];
        for ($star = 5; $star >= 1; $star--) {
            $count = $subset->where('overall_rating', $star)->count();
            $distribution[] = [
                'rating' => $star,
                'count' => $count,
                'percentage' => $total > 0 ? round(($count / $total) * 100, 1) : 0.0,
            ];
        }

        $band = match (true) {
            $total === 0 => 'No Responses Yet',
            $avg >= 4.5 => 'Excellent',
            $avg >= 3.8 => 'Very Good',
            $avg >= 3.0 => 'Satisfactory',
            default => 'Needs Improvement',
        };

        return [
            'total_responses' => $total,
            'average_rating' => $avg,
            'satisfaction_band' => $band,
            'low_rating_count' => $subset->where('overall_rating', '<=', 2)->count(),
            'rating_distribution' => $distribution,
        ];
    }

    /**
     * Build complete analytics & visualization data for a feedback form,
     * split into Participant Event Feedback ('event') and Staff Organizer Evaluation ('organizer').
     *
     * @return array<string, mixed>
     */
    public function buildFormAnalytics(FeedbackForm $form): array
    {
        $form->loadMissing(['event.category', 'event.organizer', 'questions']);

        $submissions = FeedbackSubmission::query()
            ->where('form_id', $form->id)
            ->with(['user:id,university_id,full_name,faculty,role_id', 'user.role:id,name', 'answers'])
            ->orderByDesc('submitted_at')
            ->get();

        $eventSubs = $submissions->where('evaluation_type', 'event');
        $organizerSubs = $submissions->where('evaluation_type', 'organizer');

        $overallSummary = $this->summarizeSubset($submissions);
        $eventSummary = $this->summarizeSubset($eventSubs);
        $organizerSummary = $this->summarizeSubset($organizerSubs);

        // Cross-module participation metrics (Module 4 tables)
        $registeredCount = EventRegistration::query()
            ->where('event_id', $form->event_id)
            ->where('status', 'registered')
            ->count();

        $attendedCount = AttendanceLog::query()
            ->whereHas('registration', function ($q) use ($form) {
                $q->where('event_id', $form->event_id);
            })
            ->distinct('registration_id')
            ->count('registration_id');

        $denominator = $attendedCount > 0 ? $attendedCount : $registeredCount;
        $responseRate = $denominator > 0
            ? round(($eventSubs->count() / $denominator) * 100, 1)
            : 0.0;

        // Per-question analysis (tagged with target_type: 'event' or 'organizer')
        $questionBreakdown = [];
        foreach ($form->questions as $question) {
            $answers = FeedbackAnswer::query()
                ->where('question_id', $question->id)
                ->get();

            $entry = [
                'question_id' => $question->id,
                'target_type' => $question->target_type ?? 'event',
                'question_text' => $question->question_text,
                'question_type' => $question->question_type,
                'is_required' => $question->is_required,
                'answer_count' => $answers->count(),
            ];

            if ($question->question_type === 'rating') {
                $rated = $answers->whereNotNull('rating_value');
                $entry['average_rating'] = $rated->count() > 0
                    ? round((float) $rated->avg('rating_value'), 2)
                    : 0.0;
                $dist = [];
                for ($s = 5; $s >= 1; $s--) {
                    $c = $rated->where('rating_value', $s)->count();
                    $dist[] = [
                        'rating' => $s,
                        'count' => $c,
                        'percentage' => $rated->count() > 0 ? round(($c / $rated->count()) * 100, 1) : 0.0,
                    ];
                }
                $entry['distribution'] = $dist;
            } elseif ($question->question_type === 'multiple_choice') {
                $options = is_array($question->options_json) ? $question->options_json : [];
                $counts = [];
                foreach ($options as $opt) {
                    $c = $answers->where('answer_text', $opt)->count();
                    $counts[] = [
                        'option' => $opt,
                        'count' => $c,
                        'percentage' => $answers->count() > 0 ? round(($c / $answers->count()) * 100, 1) : 0.0,
                    ];
                }
                $entry['option_counts'] = $counts;
            } else {
                $entry['sample_answers'] = $answers
                    ->pluck('answer_text')
                    ->filter(fn ($v) => is_string($v) && trim($v) !== '')
                    ->values()
                    ->all();
            }

            $questionBreakdown[] = $entry;
        }

        return [
            'form' => [
                'id' => $form->id,
                'event_id' => $form->event_id,
                'title' => $form->title,
                'description' => $form->description,
                'is_open' => $form->is_open,
                'closes_at' => $form->closes_at?->toIso8601String(),
            ],
            'event' => [
                'id' => $form->event?->id,
                'title' => $form->event?->title,
                'status' => $form->event?->status,
                'category' => $form->event?->category?->name,
                'organizer' => $form->event?->organizer?->full_name,
            ],
            'summary' => [
                'total_responses' => $overallSummary['total_responses'],
                'average_rating' => $overallSummary['average_rating'],
                'satisfaction_band' => $overallSummary['satisfaction_band'],
                'registered_participants' => $registeredCount,
                'attended_participants' => $attendedCount,
                'response_rate_percent' => $responseRate,
                'low_rating_count' => $overallSummary['low_rating_count'],
            ],
            'event_feedback' => $eventSummary,
            'organizer_evaluation' => $organizerSummary,
            'rating_distribution' => $overallSummary['rating_distribution'],
            'question_breakdown' => $questionBreakdown,
            'observer_activity' => [
                'cached_rating_stats' => Cache::get("event_rating_stats_{$form->event_id}"),
                'low_rating_alerts' => Cache::get("feedback_low_rating_alerts_{$form->id}", []),
                'audit_log' => Cache::get("feedback_audit_log_{$form->id}", []),
            ],
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * Build a CSV string for Evaluation Report Export with CSV formula-injection neutralization.
     */
    public function buildEvaluationCsv(FeedbackForm $form): string
    {
        $analytics = $this->buildFormAnalytics($form);
        $submissions = FeedbackSubmission::query()
            ->where('form_id', $form->id)
            ->with(['user:id,university_id,full_name,faculty,role_id', 'user.role:id,name', 'answers.question'])
            ->orderByDesc('submitted_at')
            ->get();

        $handle = fopen('php://temp', 'r+');

        fputcsv($handle, ['TAR UMT Event Management System - Event & Organizer Evaluation Report']);
        fputcsv($handle, ['Event Title', $this->safeCsvCell($analytics['event']['title'] ?? '')]);
        fputcsv($handle, ['Event Status', $this->safeCsvCell($analytics['event']['status'] ?? '')]);
        fputcsv($handle, ['Feedback Form', $this->safeCsvCell($analytics['form']['title'] ?? '')]);
        fputcsv($handle, ['Organizer', $this->safeCsvCell($analytics['event']['organizer'] ?? '')]);
        fputcsv($handle, ['Generated At', $analytics['generated_at']]);
        fputcsv($handle, []);

        fputcsv($handle, ['Summary Metric', 'Value']);
        fputcsv($handle, ['Participant Event Rating (Average)', $analytics['event_feedback']['average_rating'] . ' / 5 (' . $analytics['event_feedback']['total_responses'] . ' responses)']);
        fputcsv($handle, ['Staff Organizer Rating (Average)', $analytics['organizer_evaluation']['average_rating'] . ' / 5 (' . $analytics['organizer_evaluation']['total_responses'] . ' responses)']);
        fputcsv($handle, ['Combined Overall Average', $analytics['summary']['average_rating'] . ' / 5']);
        fputcsv($handle, ['Participant Response Rate (%)', $analytics['summary']['response_rate_percent'] . '%']);
        fputcsv($handle, ['Low Ratings (<= 2 Stars)', $analytics['summary']['low_rating_count']]);
        fputcsv($handle, []);

        fputcsv($handle, ['Submission ID', 'Evaluation Type', 'University ID', 'Member Name', 'Role', 'Faculty', 'Rating', 'Comments', 'Submitted At', 'Question Answers']);

        foreach ($submissions as $sub) {
            $answerParts = [];
            foreach ($sub->answers as $ans) {
                $qText = $ans->question?->question_text ?? "Q#{$ans->question_id}";
                $val = $ans->rating_value !== null ? "{$ans->rating_value}/5" : ($ans->answer_text ?? '');
                $answerParts[] = "{$qText}: {$val}";
            }

            $evalLabel = ($sub->evaluation_type ?? 'event') === 'organizer'
                ? 'Organizer Evaluation (Staff)'
                : 'Event Feedback (Participant)';

            fputcsv($handle, [
                $sub->id,
                $evalLabel,
                $this->safeCsvCell($sub->user?->university_id ?? ''),
                $this->safeCsvCell($sub->user?->full_name ?? ''),
                $this->safeCsvCell($sub->user?->role?->name ?? ''),
                $this->safeCsvCell($sub->user?->faculty ?? ''),
                $sub->overall_rating,
                $this->safeCsvCell($sub->comments ?? ''),
                $sub->submitted_at?->toDateTimeString() ?? '',
                $this->safeCsvCell(implode(' | ', $answerParts)),
            ]);
        }

        rewind($handle);
        $csv = stream_get_contents($handle);
        fclose($handle);

        return $csv ?: '';
    }

    /**
     * Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR) in exported CSV cells.
     */
    private function safeCsvCell(string $value): string
    {
        $clean = str_replace(["\r\n", "\r", "\n"], ' ', trim($value));
        if ($clean !== '' && preg_match('/^[=+\-@\t]/', $clean)) {
            return "'" . $clean;
        }
        return $clean;
    }
}
