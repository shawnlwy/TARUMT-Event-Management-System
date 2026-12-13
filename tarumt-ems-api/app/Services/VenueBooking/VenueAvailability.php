<?php

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\Services\VenueBooking;

use App\Models\Venue;
use App\Models\VenueBooking;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

final class VenueAvailability
{
    // The caller keeps this transaction open until the booking has been written.
    public function requireBookableVenue(int $venueId, CarbonImmutable $start, CarbonImmutable $end): Venue
    {
        $venue = Venue::findOrFail($venueId);
        $lineage = $this->venueLineage($venue);

        // Lock ancestors before checking bookings so a parent and child cannot be booked concurrently.
        $locked = Venue::query()->whereKey($lineage)->orderBy('venue_id')->lockForUpdate()->get();
        $venue = $locked->find($venue->getKey());
        if (!$venue || !$venue->is_bookable || $venue->status !== 'active') {
            abort(409, 'This venue is unavailable for booking.');
        }

        $relatedIds = $lineage->merge($this->lockSubtree($venue))->unique();
        $overlap = $this->overlappingBookings($start, $end)
            ->whereIn('venue_id', $relatedIds)
            ->lockForUpdate()
            ->first(['venue_id', 'status']);

        if ($overlap) {
            $location = match (true) {
                $overlap->venue_id == $venue->getKey() => 'This venue',
                $lineage->contains($overlap->venue_id) => 'A parent venue',
                default => 'A child venue',
            };
            abort(409, "{$location} already has a booking with status {$overlap->status} during the selected time.");
        }

        return $venue;
    }

    /**
     * Booking periods must start in the future, end after they start, and use 30-minute times
     * between 5:00 AM and midnight. Midnight is only valid as an end time, and it means 00:00
     * on the following day.
     */
    public function validatePeriod(CarbonImmutable $start, CarbonImmutable $end): void
    {
        if ($start->lt(CarbonImmutable::now('Asia/Kuala_Lumpur'))) {
            throw ValidationException::withMessages([
                'starts_at' => 'The start time must be in the future.',
            ]);
        }

        if ($end <= $start) {
            throw ValidationException::withMessages([
                'ends_at' => 'The end must be after the start.',
            ]);
        }

        if (!$this->isBookingTime($start, false) || !$this->isBookingTime($end, true)) {
            throw ValidationException::withMessages([
                'ends_at' => 'Use 30-minute times between 5:00 AM and 12:00 AM (midnight).',
            ]);
        }
    }

    private function isBookingTime(CarbonImmutable $time, bool $isEnd): bool
    {
        $minutes = $time->hour * 60 + $time->minute;
        if ($isEnd && $minutes === 0) {
            $minutes = 24 * 60;
        }

        $first = 5 * 60;
        $last = $isEnd ? 24 * 60 : 23 * 60 + 30;

        return $time->second === 0 && $minutes % 30 === 0 && $minutes >= $first && $minutes <= $last;
    }

    public function availableVenues(CarbonImmutable $start, CarbonImmutable $end): Collection
    {
        $this->validatePeriod($start, $end);
        $occupied = $this->overlappingBookings($start, $end)->distinct()->pluck('venue_id')->flip();
        $venues = Venue::query()->orderBy('venue_id')->get()->keyBy('venue_id');
        $ancestorsOfOccupied = $venues->only($occupied->keys()->all())
            ->flatMap(fn (Venue $venue) => $this->venueLineage($venue, $venues))
            ->flip();

        return $venues->filter(function (Venue $venue) use ($occupied, $ancestorsOfOccupied, $venues) {
            if ($venue->status !== 'active' || !$venue->is_bookable || $ancestorsOfOccupied->has($venue->getKey())) {
                return false;
            }

            return !$this->venueLineage($venue, $venues)->contains(fn ($id) => $occupied->has($id));
        })->values();
    }

    private function overlappingBookings(CarbonImmutable $start, CarbonImmutable $end, array $statuses = ['approved', 'completed']): Builder
    {
        return VenueBooking::query()
            ->whereIn('status', $statuses)
            ->where('start_datetime', '<', $end->utc())
            ->where('end_datetime', '>', $start->utc());
    }

    public function pendingConflicts(VenueBooking $booking, bool $lock = false): Collection
    {
        $venue = Venue::findOrFail($booking->venue_id);
        $related = $this->venueLineage($venue)->merge($this->subtree($venue, $lock))->unique();
        $query = $this->overlappingBookings(
            $booking->start_datetime->toImmutable(),
            $booking->end_datetime->toImmutable(),
            ['pending'],
        )->whereIn('venue_id', $related)->whereKeyNot($booking->getKey())->orderBy('id');

        return $query->when($lock, fn ($query) => $query->lockForUpdate())->get();
    }


    private function venueLineage(Venue $venue, ?Collection $venues = null): Collection
    {
        $ids = collect([$venue->getKey()]);
        $parentId = $venue->parent_venue_id;

        while ($parentId !== null && !$ids->contains($parentId)) {
            $ids->push($parentId);
            $parentId = $venues !== null
                ? $venues->get($parentId)?->parent_venue_id
                : Venue::query()->whereKey($parentId)->value('parent_venue_id');
        }

        return $ids;
    }

    public function lockSubtree(Venue $venue): Collection
    {
        return $this->subtree($venue, true);
    }

    private function subtree(Venue $venue, bool $lock): Collection
    {
        $affected = collect([$venue->getKey()]);
        $parents = $affected;

        while ($parents->isNotEmpty()) {
            $parents = Venue::query()
                ->whereIn('parent_venue_id', $parents)
                ->whereNotIn('venue_id', $affected)
                ->when($lock, fn ($query) => $query->lockForUpdate())
                ->pluck('venue_id');
            $affected = $affected->merge($parents);
        }

        return $affected;
    }
}
