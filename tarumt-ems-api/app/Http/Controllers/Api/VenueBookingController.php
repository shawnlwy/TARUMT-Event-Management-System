<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\Venue;
use App\Models\VenueBooking;
use App\Services\VenueBookingService;
use Carbon\Carbon;
use Illuminate\Http\Request;

class VenueBookingController extends Controller
{
    public function __construct(protected VenueBookingService $venueService) {}

    /**
     * List venues (non-admins see active & bookable venues).
     * Optionally attach is_available and conflict_reason for ?event_id= or ?start_datetime=&end_datetime=.
     * GET /api/venues
     */
    public function index(Request $request)
    {
        $isAdmin = $request->user()->role?->name === 'admin';

        $query = Venue::with('parent:venue_id,venue_name')->orderBy('venue_name');

        if (!$isAdmin) {
            $query->where('status', 'active')->where('is_bookable', true);
        }

        $start = null;
        $end   = null;

        if ($request->filled('event_id')) {
            $event = Event::with('schedules')->findOrFail($request->integer('event_id'));

            if ($event->schedules->isNotEmpty()) {
                $start = Carbon::parse($event->schedules->map(fn ($s) => $s->bookingStart())->min());
                $end   = Carbon::parse($event->schedules->map(fn ($s) => $s->bookingEnd())->max());
            }
        } elseif ($request->filled('start_datetime') && $request->filled('end_datetime')) {
            $validated = $request->validate([
                'start_datetime' => 'required|date',
                'end_datetime'   => 'required|date|after:start_datetime',
            ]);

            $start = Carbon::parse($validated['start_datetime']);
            $end   = Carbon::parse($validated['end_datetime']);
        }

        $venues = $query->get();

        if ($start !== null && $end !== null) {
            $venues->each(function (Venue $venue) use ($start, $end) {
                $conflict = $this->venueService->findConflict($venue, $start, $end);
                $venue->setAttribute('is_available', $conflict === null);
                $venue->setAttribute('conflict_reason', $conflict);
            });
        }

        return response()->json(['data' => $venues]);
    }

    /**
     * Organizer: Request a venue booking for an approved/published event.
     * POST /api/events/{id}/venue-bookings
     */
    public function store(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $validated = $request->validate([
            'venue_id'       => 'required|integer|exists:venues,venue_id',
            'start_datetime' => 'nullable|date',
            'end_datetime'   => 'nullable|date|after:start_datetime',
            'remarks'        => 'nullable|string|max:500',
        ]);

        $venue   = Venue::where('venue_id', $validated['venue_id'])->firstOrFail();
        $booking = $this->venueService->createBooking(
            $event,
            $venue,
            $request->user()->id,
            $validated['start_datetime'] ?? null,
            $validated['end_datetime'] ?? null,
            $validated['remarks'] ?? null
        );

        return response()->json([
            'message' => 'Venue booking submitted for admin approval.',
            'booking' => $booking->load('venue:venue_id,venue_name,max_capacity,floor'),
        ], 201);
    }

    /**
     * Organizer or Admin: Cancel a pending or approved venue booking.
     * PATCH /api/venue-bookings/{booking}/cancel
     */
    public function cancel(Request $request, VenueBooking $booking)
    {
        $user = $request->user();
        $canManage = $user->role?->name === 'admin'
            || ($booking->event && $booking->event->canBeManagedBy($user));

        if (!$canManage) {
            return response()->json(['message' => 'Unauthorized: You cannot cancel this venue booking.'], 403);
        }

        $validated = $request->validate([
            'remarks' => 'nullable|string|max:500',
        ]);

        $booking->state()->cancel($validated['remarks'] ?? null);

        return response()->json([
            'message' => 'Venue booking cancelled.',
            'booking' => $booking->fresh('venue:venue_id,venue_name'),
        ]);
    }

    /**
     * Admin: List venue bookings (filterable by ?status=pending).
     * GET /api/admin/venue-bookings
     */
    public function adminIndex(Request $request)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $query = VenueBooking::with([
            'venue:venue_id,venue_name,max_capacity,floor,parent_venue_id',
            'event:id,title,status,organizer_id',
            'event.organizer:id,full_name,faculty',
            'requester:id,full_name,email',
        ])->latest();

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        return response()->json(['data' => $query->get()]);
    }

    /**
     * Admin: Approve or reject a pending venue booking.
     * PATCH /api/admin/venue-bookings/{booking}/review
     */
    public function review(Request $request, VenueBooking $booking)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $validated = $request->validate([
            'decision' => 'required|in:approved,rejected',
            'remarks'  => 'nullable|string|max:500',
        ]);

        match ($validated['decision']) {
            'approved' => $booking->state()->approve($request->user()->id, $validated['remarks'] ?? null),
            'rejected' => $booking->state()->reject($request->user()->id, $validated['remarks'] ?? null),
        };

        return response()->json([
            'message' => "Venue booking {$validated['decision']}.",
            'booking' => $booking->fresh(['venue:venue_id,venue_name', 'event:id,title,status']),
        ]);
    }
}
