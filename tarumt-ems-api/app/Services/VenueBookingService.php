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

    private function period(Event $event, ?int $scheduleId): array
    {
        $schedules = $event->schedules;
        $schedule = $scheduleId !== null
            ? $schedules->find($scheduleId)
            : ($schedules->count() === 1 ? $schedules->first() : null);
        abort_unless($schedule, 422, 'Select a session from this event before booking a venue.');
        abort_unless($schedule->bookingStart() && $schedule->bookingEnd(), 422, 'Set the session start and end times before booking a venue.');

        $start = CarbonImmutable::instance($schedule->bookingStart())->setTimezone('Asia/Kuala_Lumpur');
        $end = CarbonImmutable::instance($schedule->bookingEnd())->setTimezone('Asia/Kuala_Lumpur');
        $this->availability->validatePeriod($start, $end);

        return [$start, $end];
    }

    public function availableFor(Event $event, ?int $scheduleId = null)
    {
        return $this->availability->availableVenues(...$this->period($event, $scheduleId));
    }

    public function createBooking(Event $event, int $venueId, int $userId, ?string $remarks, ?int $scheduleId = null): VenueBooking
    {
        return DB::transaction(function () use ($event, $venueId, $userId, $remarks, $scheduleId) {
            $event = Event::query()->lockForUpdate()->findOrFail($event->id);
            abort_if($event->requires_venue === false, 422, 'This event does not require a venue.');
            abort_unless(in_array($event->status, ['approved', 'published'], true), 422, 'Venues can only be booked after the event is approved.');
            [$start, $end] = $this->period($event, $scheduleId);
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
