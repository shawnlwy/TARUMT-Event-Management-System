<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use Illuminate\Http\Request;

class EventApprovalController extends Controller
{
    /**
     * Organizer submits a draft/revised event for Admin approval.
     * PATCH /api/events/{id}/submit
     */
    public function submit(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        // Ensure only the event's creator can submit it
        if ($request->user()->id !== $event->organizer_id) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $event->state()->submit();

        return response()->json([
            'message' => 'Event proposal submitted for admin approval.',
            'event'   => $event->fresh(['schedules', 'category']),
        ]);
    }

    /**
     * Admin lists all events waiting for approval.
     * GET /api/admin/events/pending
     */
    public function pendingList()
    {
        $events = Event::with(['organizer:id,full_name,university_id,faculty', 'category', 'schedules'])
            ->where('status', 'pending_approval')
            ->latest()
            ->get();

        return response()->json(['data' => $events]);
    }

    /**
     * Admin approves, rejects, or requests revision on a proposal.
     * PATCH /api/admin/events/{id}/review
     */
    public function review(Request $request, int $id)
    {
        $validated = $request->validate([
            'decision' => 'required|in:approved,rejected,revision_requested',
            'remarks'  => 'required_unless:decision,approved|nullable|string|max:1000',
        ]);

        $event = Event::findOrFail($id);

        // Delegates transition & EventApproval logging to PendingApprovalState
        $event->state()->review(
            $validated['decision'],
            $validated['remarks'] ?? null,
            $request->user()->id
        );

        return response()->json([
            'message' => "Event has been {$validated['decision']}.",
            'event'   => $event->fresh(['approvals.admin:id,full_name', 'schedules']),
        ]);
    }
}