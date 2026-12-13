<?php

/**
 * Contributor: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 * Scope: Original event-linked booking workflow.
 */

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\Services;

use App\Models\Event;
use App\Models\VenueBooking;
use App\Services\VenueBooking\VenueAvailability;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class VenueBookingService
{
    public function __construct(private readonly VenueAvailability $availability) {}

    public function period(Event $event): array
    {
        $schedules = $event->schedules;
        abort_if($schedules->isEmpty(), 422, 'Add at least one session before booking a venue.');

        foreach ($schedules as $schedule) {
            abort_unless(
                $schedule->bookingStart() && $schedule->bookingEnd() && $schedule->bookingEnd() > $schedule->bookingStart(),
                422,
                'Set a valid booking window for every event session.',
            );
        }

        $start = CarbonImmutable::instance($schedules->min(fn ($schedule) => $schedule->bookingStart()))
            ->setTimezone('Asia/Kuala_Lumpur');
        $end = CarbonImmutable::instance($schedules->max(fn ($schedule) => $schedule->bookingEnd()))
            ->setTimezone('Asia/Kuala_Lumpur');
        $this->availability->validatePeriod($start, $end);

        return [$start, $end];
    }

    public function availableFor(CarbonImmutable $start, CarbonImmutable $end)
    {
        return $this->availability->availableVenues($start, $end);
    }

    public function createBooking(Event $event, int $venueId, int $userId, ?string $remarks): VenueBooking
    {
        return DB::transaction(function () use ($event, $venueId, $userId, $remarks) {
            $event = Event::query()->lockForUpdate()->findOrFail($event->id);
            abort_if($event->requires_venue === false, 422, 'This event does not require a venue.');
            abort_unless(in_array($event->status, ['approved', 'published'], true), 422, 'Venues can only be booked after the event is approved.');
            [$start, $end] = $this->period($event);
            $venue = $this->availability->requireBookableVenue($venueId, $start, $end);

            return $venue->bookings()->create([
                'event_id' => $event->id,
                'requested_by' => $userId,
                'start_datetime' => $start->utc(),
                'end_datetime' => $end->utc(),
                'status' => 'pending',
                'remarks' => $remarks,
            ]);
        }, 3);
    }
}
