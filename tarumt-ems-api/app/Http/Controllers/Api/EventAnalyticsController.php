<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.9 Reminders & Event Analytics
 * Purpose:  Analytics across events: registrations, waiting lists, attendance and no-show rates, CSV export.
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Support\Csv;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Event Analytics Dashboard — every event an organiser runs (all events for
 * an admin) side by side, where the attendance report covers one event.
 *
 *   GET /api/registration/analytics          figures, by month and category
 *   GET /api/registration/analytics/export   the same events as CSV
 *
 * Optional ?from=YYYY-MM-DD&to=YYYY-MM-DD filter by when the event starts
 * (Malaysia time). Only published / completed events that take
 * registrations count. Attendance and no-show rates use events that have
 * already ended, so an event still to come never shows as all no-shows.
 */
class EventAnalyticsController extends Controller
{
    private const TZ = 'Asia/Kuala_Lumpur';

    public function index(Request $request)
    {
        $rows = $this->rows($request);
        $ended = $rows->where('finished', true);
        $endedRegistered = $ended->sum('registered');
        $endedAttended = $ended->sum('attended');

        // Per month / category: seats in ended events and how many of those
        // came (so an event still to come never reads as all no-shows), plus
        // the seats in events still to come, shown separately.
        $group = fn (Collection $events) => [
            'registered' => $events->sum('registered'),
            'ended_registered' => $events->where('finished', true)->sum('registered'),
            'attended' => $events->where('finished', true)->sum('attended'),
            'upcoming_registered' => $events->where('finished', false)->sum('registered'),
            'waitlisted' => $events->sum('waitlisted'),
        ];

        return [
            'total_events' => $rows->count(),
            'registered' => $rows->sum('registered'),
            'waitlisted' => $rows->sum('waitlisted'),
            'completed_registrations' => $endedRegistered,
            'attended' => $endedAttended,
            'no_show' => $endedRegistered - $endedAttended,
            'attendance_rate' => $endedRegistered ? round($endedAttended * 100 / $endedRegistered, 1) : null,
            'no_show_rate' => $endedRegistered ? round(($endedRegistered - $endedAttended) * 100 / $endedRegistered, 1) : null,
            'monthly' => $rows->groupBy('month')->sortKeys()->map($group),
            'categories' => $rows->groupBy('category')->map($group),
            'events' => $rows,
        ];
    }

    public function export(Request $request)
    {
        $rows = $this->rows($request);

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Event', 'Category', 'Month (MYT)', 'Ended', 'Confirmed', 'Waitlisted', 'Cancelled', 'Attended', 'No-show']);
            foreach ($rows as $row) {
                fputcsv($out, array_map(Csv::safe(...), [
                    $row['title'], $row['category'], $row['month'], $row['finished'] ? 'Yes' : 'No',
                    $row['registered'], $row['waitlisted'], $row['cancelled'], $row['attended'], $row['no_show'] ?? 'N/A',
                ]));
            }
            fclose($out);
        }, 'event-analytics.csv', ['Content-Type' => 'text/csv']);
    }

    /** One row of figures per event in scope. */
    private function rows(Request $request): Collection
    {
        $data = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', ...($request->filled('from') ? ['after_or_equal:from'] : [])],
        ]);
        $from = isset($data['from']) ? Carbon::parse($data['from'], self::TZ)->startOfDay() : null;
        $to = isset($data['to']) ? Carbon::parse($data['to'], self::TZ)->endOfDay() : null;
        $user = $request->user();

        return Event::query()
            ->whereIn('status', ['published', 'completed'])
            ->where('requires_registration', true)
            // Same scope as the organiser's event list: their own events and
            // their series' editions; an admin sees every event.
            ->when(! $user->hasRole('admin'), fn ($q) => $q->where(fn ($q) => $q
                ->where('organizer_id', $user->id)
                ->orWhereHas('series', fn ($s) => $s->where('owner_id', $user->id))))
            ->with('category:id,name')
            ->withMin('schedules', 'start_datetime')
            ->withMax('schedules', 'end_datetime')
            ->withCount([
                'registrations as registered' => fn ($q) => $q->where('status', 'registered'),
                'registrations as waitlisted' => fn ($q) => $q->where('status', 'waitlisted'),
                'registrations as cancelled' => fn ($q) => $q->where('status', 'cancelled'),
                // Checked in to at least one session — the attendance report's rule.
                'registrations as attended' => fn ($q) => $q->where('status', 'registered')->whereHas('attendanceLogs'),
            ])
            ->get()
            ->map(function (Event $event) {
                $start = $event->schedules_min_start_datetime ? Carbon::parse($event->schedules_min_start_datetime) : null;
                $end = $event->schedules_max_end_datetime ? Carbon::parse($event->schedules_max_end_datetime) : null;
                $finished = $end !== null && $end->lte(now());

                return [
                    'id' => $event->id,
                    'title' => $event->title,
                    'category' => $event->category?->name ?? 'Uncategorised',
                    'start' => $start,
                    'month' => $start?->copy()->timezone(self::TZ)->format('Y-m') ?? 'Unscheduled',
                    'finished' => $finished,
                    'registered' => (int) $event->registered,
                    'waitlisted' => (int) $event->waitlisted,
                    'cancelled' => (int) $event->cancelled,
                    'attended' => (int) $event->attended,
                    'no_show' => $finished ? (int) $event->registered - (int) $event->attended : null,
                ];
            })
            ->filter(fn (array $row) => (! $from || ($row['start'] && $row['start']->gte($from)))
                && (! $to || ($row['start'] && $row['start']->lte($to))))
            ->sortBy(fn (array $row) => $row['start']?->timestamp ?? PHP_INT_MAX)
            ->values();
    }
}
