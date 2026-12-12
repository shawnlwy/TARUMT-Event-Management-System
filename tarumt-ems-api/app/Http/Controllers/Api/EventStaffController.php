<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventStaff;
use Illuminate\Http\Request;

class EventStaffController extends Controller
{
    /**
     * Organizer: List all staff applications for an event.
     * GET /api/events/{id}/staff
     */
    public function index(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $staff = $event->staff()
            ->with(['user:id,full_name,university_id,email,faculty', 'decider:id,full_name'])
            ->latest()
            ->get();

        return response()->json(['data' => $staff]);
    }

    /**
     * Organizer: Approve, reject (from pending), or revoke (from approved) a staff application.
     * PATCH /api/event-staff/{staff}/review
     */
    public function review(Request $request, EventStaff $staff)
    {
        if (!$staff->event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $validated = $request->validate([
            'decision' => 'required|in:approved,rejected,revoked',
        ]);

        match ($validated['decision']) {
            'approved' => $staff->state()->approve($request->user()->id),
            'rejected' => $staff->state()->reject($request->user()->id),
            'revoked'  => $staff->state()->revoke($request->user()->id),
        };

        return response()->json([
            'message' => "Staff application {$validated['decision']}.",
            'staff'   => $staff->fresh(['user:id,full_name,university_id,email,faculty', 'decider:id,full_name']),
        ]);
    }
}
