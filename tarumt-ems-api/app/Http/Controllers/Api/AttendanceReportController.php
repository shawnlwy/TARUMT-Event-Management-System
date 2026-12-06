<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Policies\AttendancePolicy;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Function covered: Attendance Report Generation.
 */
class AttendanceReportController extends Controller
{
    public function __construct(private AttendancePolicy $policy)
    {
    }

    /** GET /api/events/{event}/attendance-report */
    public function summary(Request $request, Event $event)
    {
        abort_unless($this->policy->viewAttendance($request->user(), $event), 403);

        $registrations = EventRegistration::where('event_id', $event->id)
            ->withCount('attendanceLogs')
            ->get();

        $confirmed = $registrations->where('status', 'registered');
        $attended = $confirmed->where('attendance_logs_count', '>', 0);

        return [
            'event_id' => $event->id,
            'event_title' => $event->title,
            'registered_count' => $confirmed->count(),
            'waitlisted_count' => $registrations->where('status', 'waitlisted')->count(),
            'cancelled_count' => $registrations->where('status', 'cancelled')->count(),
            'attended_count' => $attended->count(),
            'no_show_count' => $confirmed->count() - $attended->count(),
            'attendance_rate' => $confirmed->count() > 0
                ? round($attended->count() / $confirmed->count() * 100, 1)
                : 0.0,
        ];
    }

    /** GET /api/events/{event}/attendance-report/export — CSV download */
    public function export(Request $request, Event $event): StreamedResponse
    {
        abort_unless($this->policy->viewAttendance($request->user(), $event), 403);

        $rows = EventRegistration::where('event_id', $event->id)
            ->with(['user:id,full_name,university_id,email', 'attendanceLogs'])
            ->orderBy('status')
            ->get();

        $filename = 'attendance-event-'.$event->id.'.csv';

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['University ID', 'Full Name', 'Email', 'Status', 'Checked In At', 'Method']);

            foreach ($rows as $registration) {
                $log = $registration->attendanceLogs->first();

                fputcsv($out, [
                    $registration->user->university_id,
                    $registration->user->full_name,
                    $registration->user->email,
                    $registration->status,
                    $log?->checked_in_at?->toDateTimeString() ?? '',
                    $log?->check_in_method ?? '',
                ]);
            }

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }
}
