<?php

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
        $start = $schedules->map->bookingStart()->filter()->min();
        $end = $schedules->map->bookingEnd()->filter()->max();

        abort_unless($start && $end, 422, 'Set the event schedule before booking a venue.');
        $start = CarbonImmutable::instance($start)->setTimezone('Asia/Kuala_Lumpur');
        $end = CarbonImmutable::instance($end)->setTimezone('Asia/Kuala_Lumpur');
        $this->availability->validatePeriod($start, $end);

        return [$start, $end];
    }

    public function availableFor(Event $event)
    {
        return $this->availability->availableVenues(...$this->period($event));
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
