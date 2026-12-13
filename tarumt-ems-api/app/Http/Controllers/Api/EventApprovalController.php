<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use Illuminate\Http\Request;

class EventApprovalController extends Controller
{
    public function submit(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not have permission to submit this event.'], 403);
        }

        $event->state()->submit();

        return response()->json([
            'message' => 'Event proposal submitted for admin approval.',
            'event'   => $event->fresh(['schedules', 'category', 'series']),
        ]);
    }

    public function unsubmit(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not have permission to unsubmit this event.'], 403);
        }

        $event->state()->unsubmit();

        return response()->json([
            'message' => 'Event proposal withdrawn back to draft.',
            'event'   => $event->fresh(['schedules', 'category', 'series']),
        ]);
    }

    public function pendingList()
    {
        $events = Event::with([
            'organizer:id,full_name,university_id,faculty',
            'category',
            'series:id,name,status',
            'schedules',
            'resourceAllocations.resource',
            'venueBookings.venue:venue_id,venue_name,max_capacity,floor',
        ])
            ->where('status', 'pending_approval')
            ->latest()
            ->get();

        return response()->json(['data' => $events]);
    }

    public function review(Request $request, int $id)
    {
        $validated = $request->validate([
            'decision' => 'required|in:approved,rejected,revision_requested',
            'remarks'  => 'required_unless:decision,approved|nullable|string|max:1000',
        ]);

        $event = Event::findOrFail($id);

        $event->state()->review(
            $validated['decision'],
            $validated['remarks'] ?? null,
            $request->user()->id
        );

        return response()->json([
            'message' => "Event has been {$validated['decision']}.",
            'event'   => $event->fresh(['approvals.admin:id,full_name', 'series', 'schedules', 'resourceAllocations.resource']),
        ]);
    }
}