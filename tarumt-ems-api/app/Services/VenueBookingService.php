<?php

namespace App\Services;

use App\Models\Event;
use App\Models\Venue;
use App\Models\VenueBooking;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class VenueBookingService
{
    /**
     * Collect the venue's own ID plus all ancestor (parent) and descendant (child) venue IDs.
     *
     * @return array<int, int>
     */
    public function getHierarchyVenueIds(Venue $venue): array
    {
        $ids = [(int) $venue->venue_id];

        // Walk up ancestors
        $parentId = $venue->parent_venue_id;
        while ($parentId !== null && !in_array((int) $parentId, $ids, true)) {
            $ids[] = (int) $parentId;
            $parentId = Venue::where('venue_id', $parentId)->value('parent_venue_id');
        }

        // Walk down descendants (BFS)
        $frontier = [(int) $venue->venue_id];
        while (!empty($frontier)) {
            $childIds = Venue::whereIn('parent_venue_id', $frontier)
                ->pluck('venue_id')
                ->map(fn ($id) => (int) $id)
                ->all();

            $newChildren = array_values(array_diff($childIds, $ids));
            if (empty($newChildren)) {
                break;
            }
            $ids      = array_merge($ids, $newChildren);
            $frontier = $newChildren;
        }

        return $ids;
    }

    /**
     * Return a conflict reason string if the venue is unavailable for [start, end], or null if available.
     */
    public function findConflict(Venue $venue, Carbon $start, Carbon $end, ?int $excludeBookingId = null): ?string
    {
        if (strtolower((string) $venue->status) !== 'active') {
            return "Venue '{$venue->venue_name}' is not active (status: {$venue->status}).";
        }

        if (!$venue->is_bookable) {
            return "Venue '{$venue->venue_name}' is not marked as bookable.";
        }

        if ($end->lte($start)) {
            return 'Booking end time must be after start time.';
        }

        $relatedIds = $this->getHierarchyVenueIds($venue);

        $conflict = VenueBooking::with('venue:venue_id,venue_name')
            ->whereIn('venue_id', $relatedIds)
            ->where('status', 'approved')
            ->when($excludeBookingId !== null, fn ($q) => $q->where('id', '!=', $excludeBookingId))
            ->where('start_datetime', '<', $end)
            ->where('end_datetime', '>', $start)
            ->first();

        if ($conflict) {
            $conflictName = $conflict->venue?->venue_name ?? "Venue #{$conflict->venue_id}";
            return "Venue '{$conflictName}' already has an approved booking from {$conflict->start_datetime} to {$conflict->end_datetime}.";
        }

        return null;
    }

    public function ensureAvailableOrFail(Venue $venue, Carbon $start, Carbon $end, ?int $excludeBookingId = null): void
    {
        $reason = $this->findConflict($venue, $start, $end, $excludeBookingId);

        if ($reason !== null) {
            throw ValidationException::withMessages([
                'venue_id' => [$reason],
            ]);
        }
    }

    public function createBooking(
        Event $event,
        Venue $venue,
        int $userId,
        ?string $startDatetime = null,
        ?string $endDatetime = null,
        ?string $remarks = null
    ): VenueBooking {
        if (!$event->requires_venue) {
            abort(422, 'This event is marked as online / no venue required.');
        }

        if (!in_array($event->status, ['approved', 'published'])) {
            abort(422, 'Venues can only be booked after the event has been approved.');
        }

        $schedules = $event->schedules()->get();
        if ($schedules->isEmpty() && (!$startDatetime || !$endDatetime)) {
            abort(422, 'Event must have schedules or explicit booking start/end times.');
        }

        $start = $startDatetime
            ? Carbon::parse($startDatetime)
            : Carbon::parse($schedules->map(fn ($s) => $s->bookingStart())->min());

        $end = $endDatetime
            ? Carbon::parse($endDatetime)
            : Carbon::parse($schedules->map(fn ($s) => $s->bookingEnd())->max());

        return DB::transaction(function () use ($event, $venue, $userId, $start, $end, $remarks) {
            $relatedIds = $this->getHierarchyVenueIds($venue);
            Venue::whereIn('venue_id', $relatedIds)->lockForUpdate()->get();

            $lockedVenue = Venue::where('venue_id', $venue->venue_id)->firstOrFail();
            $this->ensureAvailableOrFail($lockedVenue, $start, $end);

            return VenueBooking::create([
                'event_id'       => $event->id,
                'venue_id'       => $lockedVenue->venue_id,
                'requested_by'   => $userId,
                'start_datetime' => $start,
                'end_datetime'   => $end,
                'status'         => 'pending',
                'remarks'        => $remarks,
            ]);
        });
    }
}
