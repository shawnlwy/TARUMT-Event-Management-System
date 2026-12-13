<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Aggregates feedback analytics, Sentiment & Top Keywords analysis, Admin category &
 *              organizer performance overview, observer telemetry, and safe CSV evaluation reports.
 */

namespace App\Services\Feedback;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\FeedbackAnswer;
use App\Models\FeedbackForm;
use App\Models\FeedbackSubmission;
use App\Models\User;
use App\Services\Integration\Module4AttendanceClient;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

class FeedbackAnalyticsService
{
    private readonly Module4AttendanceClient $module4Client;

    public function __construct(?Module4AttendanceClient $module4Client = null)
    {
        $this->module4Client = $module4Client ?? new Module4AttendanceClient();
    }
    private const POSITIVE_WORDS = [
        'great', 'excellent', 'good', 'engaging', 'helpful', 'useful', 'clear', 'awesome', 'amazing',
        'informative', 'practical', 'professional', 'smooth', 'friendly', 'well', 'love', 'loved',
        'enjoy', 'enjoyed', 'impressive', 'cool', 'super', 'valuable', 'effective', 'organized', 'nice',
        'thank', 'thanks', 'best', 'recommend', 'inspiring', 'interactive', 'insightful',
    ];

    private const NEGATIVE_WORDS = [
        'bad', 'poor', 'rushed', 'dropped', 'slow', 'boring', 'confusing', 'unclear', 'late', 'delay',
        'delayed', 'echo', 'echoed', 'hard', 'difficult', 'crowded', 'noisy', 'issue', 'issues',
        'problem', 'problems', 'disorganized', 'short', 'long', 'hot', 'cold', 'broken', 'fail',
        'failed', 'worst', 'terrible', 'weak', 'lack', 'missing', 'unsatisfactory',
    ];

    private const STOP_WORDS = [
        'the', 'and', 'for', 'that', 'this', 'with', 'was', 'were', 'are', 'have', 'has', 'had', 'not',
        'but', 'you', 'your', 'our', 'their', 'they', 'from', 'about', 'into', 'more', 'very', 'also',
        'can', 'could', 'would', 'should', 'will', 'just', 'than', 'then', 'when', 'what', 'which',
        'there', 'here', 'all', 'any', 'some', 'please', 'next', 'time', 'before', 'after', 'during',
        'too', 'much', 'many', 'really', 'quite', 'been', 'being', 'did', 'does', 'doing', 'make',
    ];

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
     * Analyze sentiment (Positive / Neutral / Negative) and extract top recurring keywords
     * from comments and open-ended text answers.
     *
     * @return array<string, mixed>
     */
    private function analyzeSentimentAndKeywords(Collection $submissions): array
    {
        $positive = 0;
        $neutral = 0;
        $negative = 0;
        $wordCounts = [];

        foreach ($submissions as $sub) {
            $texts = [];
            if (is_string($sub->comments) && trim($sub->comments) !== '') {
                $texts[] = $sub->comments;
            }
            foreach ($sub->answers ?? [] as $ans) {
                if (is_string($ans->answer_text) && trim($ans->answer_text) !== '' && $ans->rating_value === null) {
                    $texts[] = $ans->answer_text;
                }
            }

            $combined = strtolower(implode(' ', $texts));
            $words = preg_split('/[^a-z0-9-]+/i', $combined, -1, PREG_SPLIT_NO_EMPTY) ?: [];

            $posScore = 0;
            $negScore = 0;
            foreach ($words as $w) {
                if (in_array($w, self::POSITIVE_WORDS, true)) {
                    $posScore++;
                }
                if (in_array($w, self::NEGATIVE_WORDS, true)) {
                    $negScore++;
                }
                if (strlen($w) >= 3 && !in_array($w, self::STOP_WORDS, true) && !ctype_digit($w)) {
                    $wordCounts[$w] = ($wordCounts[$w] ?? 0) + 1;
                }
            }

            // Combine text sentiment with overall rating as a tie-breaker
            if ($posScore > $negScore) {
                $positive++;
            } elseif ($negScore > $posScore) {
                $negative++;
            } else {
                if ((int) $sub->overall_rating >= 4) {
                    $positive++;
                } elseif ((int) $sub->overall_rating <= 2) {
                    $negative++;
                } else {
                    $neutral++;
                }
            }
        }

        $total = $submissions->count();
        arsort($wordCounts);
        $topKeywords = [];
        foreach (array_slice($wordCounts, 0, 12, true) as $word => $count) {
            $topKeywords[] = [
                'word' => $word,
                'count' => $count,
                'sentiment' => in_array($word, self::POSITIVE_WORDS, true)
                    ? 'positive'
                    : (in_array($word, self::NEGATIVE_WORDS, true) ? 'negative' : 'neutral'),
            ];
        }

        return [
            'positive' => [
                'count' => $positive,
                'percentage' => $total > 0 ? round(($positive / $total) * 100, 1) : 0.0,
            ],
            'neutral' => [
                'count' => $neutral,
                'percentage' => $total > 0 ? round(($neutral / $total) * 100, 1) : 0.0,
            ],
            'negative' => [
                'count' => $negative,
                'percentage' => $total > 0 ? round(($negative / $total) * 100, 1) : 0.0,
            ],
            'top_keywords' => $topKeywords,
        ];
    }

    /**
     * Build analytics, sentiment/keyword insights, reflection notes, & observer telemetry scoped by role.
     *
     * @return array<string, mixed>
     */
    public function buildFormAnalytics(FeedbackForm $form, bool $includeOrganizerEvaluation = false): array
    {
        $form->loadMissing(['event.category', 'event.organizer', 'questions']);

        $subQuery = FeedbackSubmission::query()
            ->where('form_id', $form->id)
            ->with(['user:id,university_id,full_name,faculty,role_id', 'user.role:id,name', 'answers'])
            ->orderByDesc('submitted_at');

        if (!$includeOrganizerEvaluation) {
            $subQuery->where('evaluation_type', 'event');
        }

        $submissions = $subQuery->get();
        $eventSubs = $submissions->where('evaluation_type', 'event');
        $organizerSubs = $includeOrganizerEvaluation
            ? $submissions->where('evaluation_type', 'organizer')
            : collect();

        $overallSummary = $this->summarizeSubset($submissions);
        $eventSummary = $this->summarizeSubset($eventSubs);
        $organizerSummary = $includeOrganizerEvaluation
            ? $this->summarizeSubset($organizerSubs)
            : null;

        $sentimentAnalysis = $this->analyzeSentimentAndKeywords($submissions);

        // Consume Module 4 REST Web Service (GET /api/integration/v1/events/{event}/summary)
        // for registered & attended turnout counts, with safe local Eloquent fallback.
        $remoteSummary = $this->module4Client->getEventSummary((int) $form->event_id);
        if ($remoteSummary !== null) {
            $registeredCount = $remoteSummary['registered'];
            $attendedCount = $remoteSummary['attended'];
            $summarySource = 'module4_rest_api';
        } else {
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
            $summarySource = 'local_fallback';
        }

        // Consume Module 4 REST Web Service (GET /api/integration/v1/events/{event}/attendees)
        // to determine how many checked-in attendees have not yet submitted event feedback.
        $submittedParticipantIds = $eventSubs->pluck('user_id')->map(fn ($id) => (int) $id)->unique()->all();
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

        $pendingFeedbackCount = count(array_diff($attendeeIds, $submittedParticipantIds));

        $denominator = $attendedCount > 0 ? $attendedCount : $registeredCount;
        $responseRate = $denominator > 0
            ? round(($eventSubs->count() / $denominator) * 100, 1)
            : 0.0;

        $questionBreakdown = [];
        foreach ($form->questions as $question) {
            $targetType = $question->target_type ?? 'event';
            if (!$includeOrganizerEvaluation && $targetType === 'organizer') {
                continue;
            }

            $answers = FeedbackAnswer::query()
                ->where('question_id', $question->id)
                ->get();

            $entry = [
                'question_id' => $question->id,
                'target_type' => $targetType,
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

        $rawAlerts = Cache::get("feedback_low_rating_alerts_{$form->id}", []);
        $rawAudit = Cache::get("feedback_audit_log_{$form->id}", []);
        $cachedStats = Cache::get("event_rating_stats_{$form->event_id}");

        if (!$includeOrganizerEvaluation) {
            $rawAlerts = array_values(array_filter(
                $rawAlerts,
                fn ($a) => ($a['evaluation_type'] ?? 'event') === 'event'
            ));
            $rawAudit = array_values(array_filter(
                $rawAudit,
                fn ($e) => ($e['evaluation_type'] ?? 'event') === 'event'
            ));
            if (is_array($cachedStats)) {
                unset($cachedStats['organizer_evaluation']);
            }
        }

        return [
            'can_view_organizer_evaluation' => $includeOrganizerEvaluation,
            'form' => [
                'id' => $form->id,
                'event_id' => $form->event_id,
                'title' => $form->title,
                'description' => $form->description,
                'is_open' => $form->is_open,
                'closes_at' => $form->closes_at?->toIso8601String(),
                'reflection_notes' => $form->reflection_notes,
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
                'pending_feedback_count' => $pendingFeedbackCount,
                'response_rate_percent' => $responseRate,
                'low_rating_count' => $overallSummary['low_rating_count'],
            ],
            'integration' => [
                'module4_summary_source' => $summarySource,
                'module4_attendees_source' => $attendeesSource,
                'pending_feedback_count' => $pendingFeedbackCount,
                'last_reminder' => Cache::get("feedback_last_reminder_{$form->id}"),
            ],
            'event_feedback' => $eventSummary,
            'organizer_evaluation' => $organizerSummary,
            'sentiment_analysis' => $sentimentAnalysis,
            'rating_distribution' => $overallSummary['rating_distribution'],
            'question_breakdown' => $questionBreakdown,
            'observer_activity' => [
                'cached_rating_stats' => $cachedStats,
                'low_rating_alerts' => $rawAlerts,
                'audit_log' => $rawAudit,
            ],
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * Build CSV Evaluation Report with formula-injection neutralization, reflection notes,
     * sentiment summary, and anonymous identity masking for non-Admin exports.
     */
    public function buildEvaluationCsv(FeedbackForm $form, bool $includeOrganizerEvaluation = false): string
    {
        $analytics = $this->buildFormAnalytics($form, $includeOrganizerEvaluation);

        $subQuery = FeedbackSubmission::query()
            ->where('form_id', $form->id)
            ->with(['user:id,university_id,full_name,faculty,role_id', 'user.role:id,name', 'answers.question'])
            ->orderByDesc('submitted_at');

        if (!$includeOrganizerEvaluation) {
            $subQuery->where('evaluation_type', 'event');
        }

        $submissions = $subQuery->get();

        $handle = fopen('php://temp', 'r+');

        $reportTitle = $includeOrganizerEvaluation
            ? 'TAR UMT EMS - Admin Event Feedback & Organizer Evaluation Report'
            : 'TAR UMT EMS - Organizer Event Feedback Report';

        fputcsv($handle, [$reportTitle]);
        fputcsv($handle, ['Event Title', $this->safeCsvCell($analytics['event']['title'] ?? '')]);
        fputcsv($handle, ['Event Status', $this->safeCsvCell($analytics['event']['status'] ?? '')]);
        fputcsv($handle, ['Feedback Form', $this->safeCsvCell($analytics['form']['title'] ?? '')]);
        fputcsv($handle, ['Organizer', $this->safeCsvCell($analytics['event']['organizer'] ?? '')]);
        fputcsv($handle, ['Generated At', $analytics['generated_at']]);
        fputcsv($handle, []);

        fputcsv($handle, ['Summary Metric', 'Value']);
        fputcsv($handle, ['Participant Event Rating (Average)', $analytics['event_feedback']['average_rating'] . ' / 5 (' . $analytics['event_feedback']['total_responses'] . ' responses)']);
        if ($includeOrganizerEvaluation && $analytics['organizer_evaluation']) {
            fputcsv($handle, ['Staff Organizer Rating (Average)', $analytics['organizer_evaluation']['average_rating'] . ' / 5 (' . $analytics['organizer_evaluation']['total_responses'] . ' responses)']);
        }
        fputcsv($handle, ['Participant Response Rate (%)', $analytics['summary']['response_rate_percent'] . '%']);
        fputcsv($handle, ['Sentiment (Positive / Neutral / Negative)', sprintf(
            '%s%% / %s%% / %s%%',
            $analytics['sentiment_analysis']['positive']['percentage'],
            $analytics['sentiment_analysis']['neutral']['percentage'],
            $analytics['sentiment_analysis']['negative']['percentage']
        )]);
        fputcsv($handle, ['Low Ratings (<= 2 Stars)', $analytics['summary']['low_rating_count']]);
        if (!empty($analytics['form']['reflection_notes'])) {
            fputcsv($handle, ['Post-Event Reflection / Action Plan', $this->safeCsvCell($analytics['form']['reflection_notes'])]);
        }
        fputcsv($handle, []);

        fputcsv($handle, ['Submission ID', 'Evaluation Type', 'Anonymous', 'University ID', 'Member Name', 'Role', 'Faculty', 'Rating', 'Comments', 'Submitted At', 'Question Answers']);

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

            $maskIdentity = (bool) $sub->is_anonymous && !$includeOrganizerEvaluation;
            $uniId = $maskIdentity ? 'Anonymous' : ($sub->user?->university_id ?? '');
            $memberName = $maskIdentity
                ? (($sub->evaluation_type ?? 'event') === 'organizer' ? 'Anonymous Staff' : 'Anonymous Participant')
                : ($sub->user?->full_name ?? '');
            $faculty = $maskIdentity ? '-' : ($sub->user?->faculty ?? '');

            fputcsv($handle, [
                $sub->id,
                $evalLabel,
                $sub->is_anonymous ? 'Yes' : 'No',
                $this->safeCsvCell($uniId),
                $this->safeCsvCell($memberName),
                $this->safeCsvCell($sub->user?->role?->name ?? ''),
                $this->safeCsvCell($faculty),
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
     * Build system-wide Admin analytics overview across ALL events, ALL organizers, and ALL event categories.
     *
     * @return array<string, mixed>
     */
    public function buildAdminOverview(): array
    {
        $events = Event::query()
            ->with(['category:id,name', 'organizer:id,university_id,full_name,email,faculty', 'feedbackForm'])
            ->orderByDesc('id')
            ->get();

        $allSubmissions = FeedbackSubmission::query()
            ->with(['form:id,event_id', 'form.event:id,title,organizer_id', 'form.event.organizer:id,full_name', 'user:id,full_name,university_id'])
            ->orderByDesc('submitted_at')
            ->get();

        $eventSubs = $allSubmissions->where('evaluation_type', 'event');
        $organizerSubs = $allSubmissions->where('evaluation_type', 'organizer');

        $eventSummary = $this->summarizeSubset($eventSubs);
        $organizerSummary = $this->summarizeSubset($organizerSubs);

        $statusCounts = $events->groupBy('status')->map->count()->all();
        $subsByEvent = $allSubmissions->groupBy(fn ($s) => $s->form?->event_id);

        $eventPerformance = $events->map(function (Event $event) use ($subsByEvent) {
            $subs = $subsByEvent->get($event->id, collect());
            $evS = $subs->where('evaluation_type', 'event');
            $orgS = $subs->where('evaluation_type', 'organizer');

            return [
                'event_id' => $event->id,
                'title' => $event->title,
                'status' => $event->status,
                'category' => $event->category?->name ?? 'General',
                'organizer_id' => $event->organizer_id,
                'organizer_name' => $event->organizer?->full_name ?? 'Unknown',
                'event_avg_rating' => $evS->count() > 0 ? round((float) $evS->avg('overall_rating'), 2) : 0.0,
                'event_response_count' => $evS->count(),
                'organizer_avg_rating' => $orgS->count() > 0 ? round((float) $orgS->avg('overall_rating'), 2) : 0.0,
                'organizer_response_count' => $orgS->count(),
                'total_responses' => $subs->count(),
            ];
        })->values();

        // Category Performance breakdown (Workshop, Seminar, Competition, Exhibition, etc.)
        $categoryPerformance = $events
            ->groupBy(fn (Event $e) => $e->category?->name ?? 'General')
            ->map(function (Collection $catEvents, string $categoryName) use ($subsByEvent) {
                $catSubs = $catEvents->pluck('id')->flatMap(fn ($eid) => $subsByEvent->get($eid, collect()));
                $evS = $catSubs->where('evaluation_type', 'event');
                $orgS = $catSubs->where('evaluation_type', 'organizer');

                return [
                    'category' => $categoryName,
                    'total_events' => $catEvents->count(),
                    'completed_events' => $catEvents->where('status', 'completed')->count(),
                    'event_avg_rating' => $evS->count() > 0 ? round((float) $evS->avg('overall_rating'), 2) : 0.0,
                    'event_response_count' => $evS->count(),
                    'organizer_avg_rating' => $orgS->count() > 0 ? round((float) $orgS->avg('overall_rating'), 2) : 0.0,
                    'organizer_response_count' => $orgS->count(),
                ];
            })
            ->sortByDesc(fn ($c) => [$c['event_avg_rating'], $c['organizer_avg_rating'], $c['total_events']])
            ->values();

        $organizers = User::query()
            ->whereHas('role', fn ($q) => $q->where('name', 'organizer'))
            ->orderBy('id')
            ->get(['id', 'university_id', 'full_name', 'email', 'faculty']);

        $eventsByOrganizer = $events->groupBy('organizer_id');

        $organizerPerformance = $organizers->map(function (User $org) use ($eventsByOrganizer, $subsByEvent) {
            $orgEvents = $eventsByOrganizer->get($org->id, collect());
            $eventIds = $orgEvents->pluck('id');

            $allOrgSubs = $eventIds->flatMap(fn ($eid) => $subsByEvent->get($eid, collect()));
            $evS = $allOrgSubs->where('evaluation_type', 'event');
            $staffS = $allOrgSubs->where('evaluation_type', 'organizer');

            return [
                'organizer_id' => $org->id,
                'university_id' => $org->university_id,
                'full_name' => $org->full_name,
                'email' => $org->email,
                'faculty' => $org->faculty,
                'total_events' => $orgEvents->count(),
                'completed_events' => $orgEvents->where('status', 'completed')->count(),
                'published_events' => $orgEvents->where('status', 'published')->count(),
                'staff_organizer_avg' => $staffS->count() > 0 ? round((float) $staffS->avg('overall_rating'), 2) : 0.0,
                'staff_evaluation_count' => $staffS->count(),
                'participant_event_avg' => $evS->count() > 0 ? round((float) $evS->avg('overall_rating'), 2) : 0.0,
                'participant_feedback_count' => $evS->count(),
                'low_rating_count' => $allOrgSubs->where('overall_rating', '<=', 2)->count(),
            ];
        })->sortByDesc(fn ($row) => [$row['staff_organizer_avg'], $row['participant_event_avg']])->values();

        $lowRatedEvents = $eventPerformance
            ->filter(fn ($e) => $e['event_response_count'] > 0 && $e['event_avg_rating'] <= 2.0)
            ->sortBy(fn ($e) => [$e['event_avg_rating'], -$e['event_response_count']])
            ->values();

        $lowRatedOrganizers = $organizerPerformance
            ->filter(fn ($o) => $o['staff_evaluation_count'] > 0 && $o['staff_organizer_avg'] <= 2.0)
            ->sortBy(fn ($o) => [$o['staff_organizer_avg'], -$o['staff_evaluation_count']])
            ->values();

        return [
            'totals' => [
                'total_events' => $events->count(),
                'completed_events' => $events->where('status', 'completed')->count(),
                'published_events' => $events->where('status', 'published')->count(),
                'total_organizers' => $organizers->count(),
                'total_event_feedbacks' => $eventSummary['total_responses'],
                'overall_event_avg' => $eventSummary['average_rating'],
                'total_organizer_evaluations' => $organizerSummary['total_responses'],
                'overall_organizer_avg' => $organizerSummary['average_rating'],
                'total_low_ratings' => $lowRatedEvents->count() + $lowRatedOrganizers->count(),
                'low_event_ratings' => $lowRatedEvents->count(),
                'low_organizer_ratings' => $lowRatedOrganizers->count(),
            ],
            'low_event_rating_list' => $lowRatedEvents->all(),
            'low_organizer_rating_list' => $lowRatedOrganizers->all(),
            'status_breakdown' => $statusCounts,
            'category_performance' => $categoryPerformance,
            'event_rating_distribution' => $eventSummary['rating_distribution'],
            'organizer_rating_distribution' => $organizerSummary['rating_distribution'],
            'event_performance' => $eventPerformance,
            'organizer_performance' => $organizerPerformance,
            'generated_at' => now()->toIso8601String(),
        ];
    }

    private function safeCsvCell(string $value): string
    {
        $clean = str_replace(["\r\n", "\r", "\n"], ' ', trim($value));
        if ($clean !== '' && preg_match('/^[=+\-@\t]/', $clean)) {
            return "'" . $clean;
        }
        return $clean;
    }
}
