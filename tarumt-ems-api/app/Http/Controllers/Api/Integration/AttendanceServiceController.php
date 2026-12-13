<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Exposed service: attendance, attendees, event summary and user history for Modules 1, 2 and 5.
 */

namespace App\Http\Controllers\Api\Integration;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use App\Support\IntegrationReply;
use Illuminate\Http\Request;

/**
 * Module 4's web service for the other modules (exposure side).
 *
 * Read-only, and each answer carries only what the caller needs to make its
 * decision — no emails, phone numbers or ticket tokens ever leave through
 * here (data minimisation). Callers authenticate as a module with an
 * X-Service-Key (AuthenticateService), not as a person.
 * Every answer carries status, timeStamp and requestID (IntegrationReply).
 *
 *  - Module 5 (Feedback): "did this person attend this event?" — so only
 *    real attendees can submit feedback — and "who attended?", to invite
 *    every attendee to give feedback.
 *  - Module 2 (Event Planning): registration / attendance numbers for an
 *    event — e.g. to show turnout on the event's management page.
 *  - Module 1 (Accounts / profile): the events a person attended — e.g. a
 *    co-curricular record on their profile.
 */
class AttendanceServiceController extends Controller
{
    /** GET /api/integration/v1/events/{event}/attendance/{user} */
    public function attendance(Request $request, Event $event, User $user)
    {
        $registration = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->withCount('attendanceLogs')
            ->first();

        $sessionCount = $event->schedules()->count();

        return IntegrationReply::make($request, [
            'event_id' => $event->id,
            'user_id' => $user->id,
            'registration_status' => $registration?->status ?? 'not_registered',
            'attended' => $registration?->status === 'registered' && $registration->attendance_logs_count > 0,
            'sessions_attended' => $registration?->status === 'registered' ? $registration->attendance_logs_count : 0,
            'session_count' => $sessionCount,
        ]);
    }

    /** GET /api/integration/v1/events/{event}/summary */
    public function summary(Request $request, Event $event)
    {
        $counts = EventRegistration::where('event_id', $event->id)
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $attended = EventRegistration::where('event_id', $event->id)
            ->where('status', 'registered')
            ->whereHas('attendanceLogs')
            ->count();

        $registered = (int) ($counts['registered'] ?? 0);

        return IntegrationReply::make($request, [
            'event_id' => $event->id,
            'max_capacity' => $event->max_capacity,
            'registered' => $registered,
            'waitlisted' => (int) ($counts['waitlisted'] ?? 0),
            'cancelled' => (int) ($counts['cancelled'] ?? 0),
            'attended' => $attended,
            'attendance_rate' => $registered > 0 ? round($attended / $registered * 100, 1) : 0.0,
        ]);
    }

    /**
     * GET /api/integration/v1/events/{event}/attendees — everyone who
     * attended (checked in to at least one session), so Module 5 can invite
     * them all to give feedback in one go. User ids and session counts only;
     * Module 5 looks up whatever contact details it is allowed to itself.
     */
    public function attendees(Request $request, Event $event)
    {
        $attendees = EventRegistration::where('event_id', $event->id)
            ->where('status', 'registered')
            ->whereHas('attendanceLogs')
            ->withCount('attendanceLogs')
            ->orderBy('user_id')
            ->get(['id', 'user_id'])
            ->map(fn (EventRegistration $r) => [
                'user_id' => $r->user_id,
                'sessions_attended' => $r->attendance_logs_count,
            ])
            ->values();

        $ends = $event->schedules()->max('end_datetime');

        return IntegrationReply::make($request, [
            'event_id' => $event->id,
            'session_count' => $event->schedules()->count(),
            // Feedback is usually collected once it's over; say whether it is.
            'event_ended' => $ends !== null && \Illuminate\Support\Carbon::parse($ends)->isPast(),
            'attendees' => $attendees,
        ]);
    }

    /** GET /api/integration/v1/users/{user}/attendance */
    public function history(Request $request, User $user)
    {
        $records = EventRegistration::where('user_id', $user->id)
            ->where('status', 'registered')
            ->whereHas('attendanceLogs')
            ->with([
                'event:id,title,category_id',
                'event.category:id,name',
                'event.schedules:id,event_id,start_datetime,end_datetime',
            ])
            ->withCount('attendanceLogs')
            ->get()
            ->map(fn (EventRegistration $r) => [
                'event_id' => $r->event_id,
                'title' => $r->event?->title,
                'category' => $r->event?->category?->name,
                'starts_at' => $r->event?->schedules->min('start_datetime'),
                'ends_at' => $r->event?->schedules->max('end_datetime'),
                'sessions_attended' => $r->attendance_logs_count,
                'session_count' => $r->event?->schedules->count() ?? 0,
            ])
            ->sortBy('starts_at')
            ->values();

        return IntegrationReply::make($request, ['user_id' => $user->id, 'events_attended' => $records]);
    }
}
