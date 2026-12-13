<?php

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\Services\VenueBooking;

use App\Models\VenueBooking;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class VenueBookingFacade
{
    public function __construct(private readonly VenueAvailability $availability)
    {
    }

    public function create(
        int $venueId,
        CarbonImmutable $start,
        CarbonImmutable $end,
        int $adminId,
        ?int $eventId,
        ?string $remarks,
    ): VenueBooking {
        $this->availability->validatePeriod($start, $end);

        return DB::transaction(function () use ($venueId, $start, $end, $adminId, $eventId, $remarks) {
            $venue = $this->availability->requireBookableVenue($venueId, $start, $end);

            return $venue->bookings()->create([
                'event_id' => $eventId,
                'requested_by' => $adminId,
                'approved_by' => $adminId,
                'start_datetime' => $start->utc(),
                'end_datetime' => $end->utc(),
                'status' => 'approved',
                'remarks' => $remarks,
            ]);
        }, 3);
    }
}
