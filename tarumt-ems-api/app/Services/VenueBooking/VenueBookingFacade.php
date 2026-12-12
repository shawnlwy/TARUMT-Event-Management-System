<?php

namespace App\Services\VenueBooking;

use App\Models\VenueBooking;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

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
        if ($end <= $start || !$start->isSameDay($end) || $start->format('H:i') < '08:00' || $end->format('H:i') > '21:00'
            || $start->minute % 30 !== 0 || $end->minute % 30 !== 0) {
            throw ValidationException::withMessages([
                'ends_at' => 'Choose a time between 8:00 AM and 9:00 PM on the same day, in 30-minute increments.',
            ]);
        }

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
