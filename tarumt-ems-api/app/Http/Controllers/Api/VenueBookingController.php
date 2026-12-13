<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\VenueBooking;
use App\Services\VenueBookingService;
use App\Services\VenueBooking\VenueAvailability;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Request;

class VenueBookingController extends Controller
{
    public function __construct(protected VenueBookingService $venueService)
    {
    }

    public function index(Request $request, int $id)
    {
        $event = Event::findOrFail($id);
        abort_unless($event->canBeManagedBy($request->user()), 403);

        $data = $request->validate(['schedule_id' => ['nullable', 'integer']]);

        return response()->json([
            'data' => $this->venueService->availableFor($event, $data['schedule_id'] ?? null)->map(fn($venue) => $venue->only([
                'venue_id',
                'venue_name',
                'max_capacity',
                'floor',
            ])),
        ]);
    }
    public function store(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $validated = $request->validate([
            'schedule_id' => 'nullable|integer',
            'venue_id' => 'required|integer|exists:venues,venue_id',
            'remarks' => 'nullable|string|max:500',
        ]);

        $booking = $this->venueService->createBooking(
            $event,
            $validated['venue_id'],
            $request->user()->id,
            $validated['remarks'] ?? null,
            $validated['schedule_id'] ?? null,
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

        DB::transaction(function () use ($booking, $validated) {
            $current = VenueBooking::query()->lockForUpdate()->findOrFail($booking->id);
            abort_unless($current->event_id, 404);
            $current->state()->cancel($validated['remarks'] ?? null);
        }, 3);

        return response()->json([
            'message' => 'Venue booking cancelled.',
            'booking' => $booking->fresh('venue:venue_id,venue_name'),
        ]);
    }

    /**
     * Organizer or Admin: Mark an approved venue booking as completed once the event has ended.
     * PATCH /api/venue-bookings/{booking}/complete
     */
    public function complete(Request $request, VenueBooking $booking)
    {
        $user = $request->user();
        $canManage = $user->role?->name === 'admin'
            || ($booking->event && $booking->event->canBeManagedBy($user));

        if (!$canManage) {
            return response()->json(['message' => 'Unauthorized: You cannot complete this venue booking.'], 403);
        }

        $booking->state()->complete();

        return response()->json([
            'message' => 'Venue booking marked as completed.',
            'booking' => $booking->fresh('venue:venue_id,venue_name'),
        ]);
    }

    public function completeNonEventBookings()
    {
        $completed = DB::transaction(function () {
            $bookings = VenueBooking::query()
                ->whereNull('event_id')
                ->where('status', 'approved')
                ->where('end_datetime', '<=', now())
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            foreach ($bookings as $booking) {
                $booking->state()->complete();
            }

            return $bookings->count();
        }, 3);

        return response()->json(['completed_count' => $completed]);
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

        $query = VenueBooking::whereNotNull('event_id')->with([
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

    public function reviewConflicts(VenueBooking $booking, VenueAvailability $availability)
    {
        abort_unless($booking->status === 'pending', 409, 'Only pending bookings can be reviewed.');

        $conflicts = $availability->pendingConflicts($booking)->load(['venue:venue_id,venue_name', 'event:id,title']);

        return response()->json([
            'data' => $conflicts->map(fn(VenueBooking $conflict) => [
                'id' => $conflict->id,
                'venue_name' => $conflict->venue?->venue_name,
                'event_title' => $conflict->event?->title,
            ])
        ]);
    }


    /**
     * Admin: Approve or reject a pending venue booking.
     * PATCH /api/admin/venue-bookings/{booking}/review
     */
    public function review(Request $request, VenueBooking $booking)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json([
                'message' => 'Unauthorized: Admin access required.'
            ], 403);
        }

        $validated = $request->validate([
            'decision' => 'required|in:approved,rejected',
            'remarks' => 'nullable|string|max:500',
            'confirmed_conflict_ids' => ['sometimes', 'array', 'list'],
            'confirmed_conflict_ids.*' => ['integer', 'distinct', 'min:1'],
        ]);

        $rejectedIds = DB::transaction(function () use ($booking, $request, $validated) {
            $current = VenueBooking::query()->lockForUpdate()->findOrFail($booking->id);
            $actorId = $request->user()->id;
            $remarks = $validated['remarks'] ?? null;
            if ($validated['decision'] === 'approved') {
                return $current->state()->approve($actorId, $remarks, $validated['confirmed_conflict_ids'] ?? null);
            }

            $current->state()->reject($actorId, $remarks);
            return [];
        }, 3);
        return response()->json([
            'auto_rejected_ids' => $rejectedIds,
            'message' => "Venue booking {$validated['decision']}.",
            'booking' => $booking->fresh(['venue:venue_id,venue_name', 'event:id,title,status']),
        ]);
    }
}
