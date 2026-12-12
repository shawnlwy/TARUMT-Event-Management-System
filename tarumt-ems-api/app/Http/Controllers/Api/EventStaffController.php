<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  Members apply/withdraw as event staff; organizers approve, decline or remove them.
 */

namespace App\Http\Controllers\Api;

use App\Exceptions\RegistrationException;
use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventStaff;
use App\Policies\RegistrationPolicy;
use App\Services\EventStaff\EventStaffService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Event Staff: staff apply to help run an event; its organizer decides.
 * See EventStaffService for the rules.
 */
class EventStaffController extends Controller
{
    public function __construct(private EventStaffService $staff, private RegistrationPolicy $policy)
    {
    }

    /** POST /api/events/{event}/staff-applications {message?} — staff only */
    public function apply(Request $request, Event $event)
    {
        $data = $request->validate(['message' => ['nullable', 'string', 'max:300']]);
        $message = isset($data['message']) ? (trim(strip_tags($data['message'])) ?: null) : null;

        try {
            $application = $this->staff->apply($event, $request->user(), $message);
        } catch (RegistrationException $e) {
            return $e->toResponse();
        }

        return response()->json($application, 201);
    }

    /** DELETE /api/events/{event}/staff-applications — withdraw my own application */
    public function withdraw(Request $request, Event $event)
    {
        $application = EventStaff::where('event_id', $event->id)->where('user_id', $request->user()->id)->firstOrFail();

        try {
            return $this->staff->withdraw($application);
        } catch (RegistrationException $e) {
            return $e->toResponse();
        }
    }

    /** GET /api/my/staff-events — every event I've applied to help with */
    public function mine(Request $request)
    {
        return EventStaff::where('user_id', $request->user()->id)
            ->with([
                'event:id,title,status,organizer_id,category_id',
                'event.category:id,name',
                'event.organizer:id,full_name',
                'event.schedules' => fn ($q) => $q->select('id', 'event_id', 'session_title', 'start_datetime', 'end_datetime')->orderBy('start_datetime'),
            ])
            ->latest('updated_at')
            ->get()
            ->map(function (EventStaff $application) {
                $event = $application->event;
                $event->next_session_at = $event->schedules->first()?->start_datetime;
                $event->ends_at = $event->schedules->max('end_datetime');
                $event->session_count = $event->schedules->count();

                return $application;
            });
    }

    /** GET /api/events/{event}/staff — applications for this event (organizer, admin read-only) */
    public function index(Request $request, Event $event)
    {
        abort_unless($this->policy->exportParticipants($request->user(), $event), 403);

        return EventStaff::where('event_id', $event->id)
            ->with(['user:id,full_name,university_id,email,faculty', 'decider:id,full_name'])
            ->orderByRaw("CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 WHEN 'rejected' THEN 2 WHEN 'revoked' THEN 3 ELSE 4 END")
            ->orderBy('created_at')
            ->get();
    }

    /** PATCH /api/events/{event}/staff/{eventStaff} {decision: approve|reject|revoke} — organizer only */
    public function decide(Request $request, Event $event, EventStaff $eventStaff)
    {
        abort_unless($this->policy->manageEvent($request->user(), $event), 403);
        abort_unless($eventStaff->event_id === $event->id, 404);

        $data = $request->validate(['decision' => ['required', Rule::in(['approve', 'reject', 'revoke'])]]);

        try {
            $application = $this->staff->decide($eventStaff, $request->user(), $data['decision']);
        } catch (RegistrationException $e) {
            return $e->toResponse();
        }

        return $application->load('user:id,full_name,university_id,email,faculty', 'decider:id,full_name');
    }
}
