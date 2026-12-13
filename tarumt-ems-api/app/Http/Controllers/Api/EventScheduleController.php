<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.6 QR Code Check-in
 * Purpose:  Read-only list of an event's sessions.
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventRegistration;
use Illuminate\Http\Request;

/**
 * Read-only access to an event's sessions (e.g. "Day 1 — Morning",
 * "Day 1 — Afternoon"). Creating/editing sessions belongs to event planning
 * (another module's scope); Module 4 only needs to *read* them so that
 * check-in and attendance reporting can be session-aware for multi-session
 * events, instead of collapsing every event into a single "attended / did
 * not attend" flag.
 *
 * Public for published events, same as event browsing: a participant
 * deciding whether to register needs to see what sessions they're committing
 * to before signing in. An unpublished event's sessions are only visible to
 * the same people who can see the event itself (EventBrowseController::show).
 */
class EventScheduleController extends Controller
{
    /** GET /api/events/{event}/schedules */
    public function index(Request $request, Event $event)
    {
        $user = $request->user('sanctum'); // public route: session or Bearer token
        $canView = $event->status === 'published'
            || ($user && ($event->canBeManagedBy($user)
                || EventRegistration::where('event_id', $event->id)->where('user_id', $user->id)->exists()));

        abort_unless($canView, 404);

        return $event->schedules()->orderBy('start_datetime')->get();
    }
}
