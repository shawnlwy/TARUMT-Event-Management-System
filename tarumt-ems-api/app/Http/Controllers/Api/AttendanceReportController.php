<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.8 Attendance Report Generation
 * Purpose:  Attendance report figures (per session, per faculty, late arrivals) and CSV export.
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Policies\AttendancePolicy;
use App\Support\Csv;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Function covered: Attendance Report Generation.
 *
 * Real events are rarely a single flat "attended / no-show" flag — a
 * multi-session event (workshop with a morning + afternoon block, a 2-day
 * conference, etc.) needs attendance broken down *per session*, because a
 * participant can attend session 1 and skip session 2. The summary below
 * reports both an overall picture and, when the event actually has sessions
 * (event_schedules rows), a per-session breakdown.
 */
class AttendanceReportController extends Controller
{
    public function __construct(private AttendancePolicy $policy)
    {
    }

    /** GET /api/events/{event}/attendance-report */
    public function summary(Request $request, Event $event)
    {
        abort_unless($this->policy->viewReport($request->user(), $event), 403);

        $schedules = $event->schedules()->orderBy('start_datetime')->get();

        $registrations = EventRegistration::where('event_id', $event->id)
            ->with(['user:id,full_name,university_id,faculty', 'attendanceLogs'])
            ->get();

        // Hand each check-in its session from the list above, so working out
        // lateness needs no extra query per check-in.
        foreach ($registrations as $registration) {
            foreach ($registration->attendanceLogs as $log) {
                $log->setRelation('schedule', $schedules->firstWhere('id', $log->schedule_id));
            }
        }

        $confirmed = $registrations->where('status', 'registered');
        $attendedAtLeastOnce = $confirmed->filter(fn (EventRegistration $r) => $r->attendanceLogs->isNotEmpty());
        $checkIns = $confirmed->flatMap(fn (EventRegistration $r) => $r->attendanceLogs);
        $lateCheckIns = $checkIns->filter(fn (AttendanceLog $log) => $log->minutesLate() !== null);

        $sessionBreakdown = $schedules->map(function ($schedule) use ($confirmed, $checkIns) {
            $logs = $checkIns->where('schedule_id', $schedule->id);
            $attendedCount = $logs->count();

            return [
                'schedule_id' => $schedule->id,
                'session_title' => $schedule->session_title,
                'start_datetime' => $schedule->start_datetime,
                'end_datetime' => $schedule->end_datetime,
                'attended_count' => $attendedCount,
                'late_count' => $logs->filter(fn (AttendanceLog $log) => $log->minutesLate() !== null)->count(),
                'registered_count' => $confirmed->count(),
                'attendance_rate' => $this->rate($attendedCount, $confirmed->count()),
            ];
        })->values();

        // Who signed up and who came, by faculty, largest group first.
        $faculties = $confirmed
            ->groupBy(fn (EventRegistration $r) => $r->user?->faculty ?: 'Not stated')
            ->map(fn ($group, $faculty) => [
                'faculty' => $faculty,
                'registered_count' => $group->count(),
                'attended_count' => $group->filter(fn (EventRegistration $r) => $r->attendanceLogs->isNotEmpty())->count(),
            ])
            ->sortByDesc('registered_count')
            ->values();

        return [
            'event_id' => $event->id,
            'event_title' => $event->title,
            // "Multi-session" means there's an actual per-session breakdown
            // worth showing — an event with exactly one schedule still has
            // its one real date/time, but nothing to compare it against.
            'is_multi_session' => $schedules->count() > 1,
            'registered_count' => $confirmed->count(),
            'waitlisted_count' => $registrations->where('status', 'waitlisted')->count(),
            'cancelled_count' => $registrations->where('status', 'cancelled')->count(),
            // For a multi-session event this means "showed up to at least one
            // session" — per-session rates below tell the finer-grained story.
            'attended_count' => $attendedAtLeastOnce->count(),
            'no_show_count' => $confirmed->count() - $attendedAtLeastOnce->count(),
            'attendance_rate' => $this->rate($attendedAtLeastOnce->count(), $confirmed->count()),
            // Late arrivals, counted per check-in (one person can be late to
            // two sessions). The grace period comes with them for the page.
            'check_in_count' => $checkIns->count(),
            'late_count' => $lateCheckIns->count(),
            'late_after_minutes' => (int) config('attendance.late_after_minutes'),
            'sessions' => $sessionBreakdown,
            'faculties' => $faculties,
            'session_count' => $schedules->count(),
            // Before the event has ended, nobody is a "no-show" yet — just
            // not checked in so far.
            'event_ended' => $schedules->isNotEmpty() && $schedules->max('end_datetime')->isPast(),
            // One row per confirmed attendee, for the searchable roster.
            'attendees' => $confirmed->map(fn (EventRegistration $r) => [
                'registration_id' => $r->id,
                'full_name' => $r->user?->full_name,
                'university_id' => $r->user?->university_id,
                'faculty' => $r->user?->faculty,
                'sessions_attended' => $r->attendanceLogs->count(),
                'sessions_late' => $r->attendanceLogs->filter(fn (AttendanceLog $log) => $log->minutesLate() !== null)->count(),
                // Most minutes late across their check-ins, or null if never late.
                'minutes_late' => $r->attendanceLogs->map(fn (AttendanceLog $log) => $log->minutesLate())->filter()->max(),
            ])->sortBy('full_name')->values(),
        ];
    }

    private function rate(int $part, int $whole): float
    {
        return $whole > 0 ? round($part / $whole * 100, 1) : 0.0;
    }

    /** GET /api/events/{event}/attendance-report/export — CSV download */
    public function export(Request $request, Event $event): StreamedResponse
    {
        abort_unless($this->policy->viewReport($request->user(), $event), 403);

        $schedules = $event->schedules()->orderBy('start_datetime')->get();

        $rows = EventRegistration::where('event_id', $event->id)
            ->with(['user:id,full_name,university_id,email', 'attendanceLogs.schedule'])
            ->orderBy('status')
            ->get();

        $filename = 'attendance-event-'.$event->id.'.csv';

        return response()->streamDownload(function () use ($rows, $schedules) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['University ID', 'Full Name', 'Email', 'Status', 'Session', 'Checked In At (MYT)', 'Minutes Late', 'Method']);

            foreach ($rows as $registration) {
                // Multi-session event: one row per session so a reviewer can
                // see exactly which sessions a participant did/didn't attend,
                // not just a single collapsed flag.
                if ($schedules->isNotEmpty() && $registration->status === 'registered') {
                    foreach ($schedules as $schedule) {
                        $log = $registration->attendanceLogs->firstWhere('schedule_id', $schedule->id);

                        fputcsv($out, array_map(Csv::safe(...), [
                            $registration->user->university_id,
                            $registration->user->full_name,
                            $registration->user->email,
                            $registration->status,
                            $schedule->session_title,
                            $log?->checked_in_at?->copy()->timezone('Asia/Kuala_Lumpur')->format('Y-m-d H:i:s') ?? '',
                            $log?->minutesLate() ?? '',
                            $log?->check_in_method ?? '',
                        ]));
                    }

                    continue;
                }

                $log = $registration->attendanceLogs->first();

                fputcsv($out, array_map(Csv::safe(...), [
                    $registration->user->university_id,
                    $registration->user->full_name,
                    $registration->user->email,
                    $registration->status,
                    $log?->schedule_id ? $log->schedule?->session_title : '',
                    $log?->checked_in_at?->copy()->timezone('Asia/Kuala_Lumpur')->format('Y-m-d H:i:s') ?? '',
                    $log?->minutesLate() ?? '',
                    $log?->check_in_method ?? '',
                ]));
            }

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }
}
