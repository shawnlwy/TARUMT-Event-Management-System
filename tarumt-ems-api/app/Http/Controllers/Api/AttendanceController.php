<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 *           2.7 Attendance Tracking & Event Staff
 * Purpose:  Check-in (chooses the QR or manual strategy), live check-in count, check-in log and undo.
 */

namespace App\Http\Controllers\Api;

use App\Exceptions\CheckInFailedException;
use App\Http\Controllers\Controller;
use App\Http\Requests\CheckInRequest;
use App\Models\AttendanceLog;
use App\Models\Event;
use App\Policies\AttendancePolicy;
use App\Services\Attendance\AttendanceService;
use App\Services\Attendance\CheckIn\ManualCheckInStrategy;
use App\Services\Attendance\CheckIn\QrCheckInStrategy;
use Illuminate\Http\Request;

/**
 * Functions covered: QR Code Check-in, Attendance Tracking. QR Code
 * Generation lives on EventRegistrationController::qrCode (a registration
 * always has its token/QR ready as soon as it's created).
 */
class AttendanceController extends Controller
{
    public function __construct(
        private AttendanceService $attendance,
        private AttendancePolicy $policy,
        private QrCheckInStrategy $qrStrategy,
        private ManualCheckInStrategy $manualStrategy,
    ) {
    }

    /** POST /api/events/{event}/check-in */
    public function checkIn(CheckInRequest $request, Event $event)
    {
        abort_unless($this->policy->checkIn($request->user(), $event), 403);

        $strategy = $request->input('method') === 'manual' ? $this->manualStrategy : $this->qrStrategy;

        try {
            $log = $this->attendance->checkIn(
                $strategy,
                $event,
                $request->validated(),
                $request->user(),
                $request->integer('schedule_id') ?: null,
            );
        } catch (CheckInFailedException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        // Name, ID, faculty and photo: what door staff need to confirm the
        // person holding the phone is the person the ticket belongs to.
        return $log->load('registration.user:id,full_name,university_id,faculty,profile_photo_url', 'schedule:id,session_title');
    }

    /**
     * GET /api/events/{event}/check-in-stats?schedule_id= — live "18 of 25
     * checked in" for the door, for one session (or the whole event when it
     * has no sessions).
     */
    public function stats(Request $request, Event $event)
    {
        abort_unless($this->policy->viewAttendance($request->user(), $event), 403);

        $scheduleId = $request->integer('schedule_id') ?: null;
        abort_if($scheduleId && ! $event->schedules()->whereKey($scheduleId)->exists(), 404);
        // Same rule as check-in itself: with only one session there's
        // nothing to choose, so its check-ins are the ones counted.
        if ($scheduleId === null && $event->schedules()->count() === 1) {
            $scheduleId = $event->schedules()->value('id');
        }

        $registered = $event->registrations()->where('status', 'registered')->pluck('id');

        return [
            'registered' => $registered->count(),
            'checked_in' => AttendanceLog::whereIn('registration_id', $registered)
                ->when($scheduleId, fn ($q) => $q->where('schedule_id', $scheduleId), fn ($q) => $q->whereNull('schedule_id'))
                ->count(),
        ];
    }

    /**
     * DELETE /api/events/{event}/attendance/{attendanceLog} — undo a check-in
     * recorded by mistake. The event's organizer only; written to the audit
     * file (AttendanceService::undo).
     */
    public function undo(Request $request, Event $event, AttendanceLog $attendanceLog)
    {
        abort_unless($this->policy->undoCheckIn($request->user(), $event), 403);
        // The log must belong to *this* event — no reaching another
        // event's records through this one's URL.
        abort_unless($attendanceLog->registration?->event_id === $event->id, 404);

        $data = $request->validate(['reason' => ['nullable', 'string', 'max:200']]);

        $this->attendance->undo($attendanceLog, $request->user(), isset($data['reason']) ? trim(strip_tags($data['reason'])) : null);

        return response()->json(['message' => 'Check-in undone.']);
    }

    /** GET /api/events/{event}/attendance */
    public function index(Request $request, Event $event)
    {
        abort_unless($this->policy->viewAttendance($request->user(), $event), 403);

        return AttendanceLog::query()
            ->whereHas('registration', fn ($q) => $q->where('event_id', $event->id))
            ->with(['registration.user:id,full_name,university_id', 'scanner:id,full_name', 'schedule:id,session_title,start_datetime,end_datetime'])
            ->orderByDesc('checked_in_at')
            ->get()
            ->each(fn (AttendanceLog $log) => $log->setAttribute('minutes_late', $log->minutesLate()));
    }
}
