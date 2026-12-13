<?php

/**
 * Contributor: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 * Scope: Original event venue-booking state workflow.
 */

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\States\VenueBooking;

use Symfony\Component\HttpKernel\Exception\HttpException;

class ApprovedVenueBookingState extends VenueBookingState
{
    public function cancel(?string $remarks = null): void
    {
        $this->transitionTo('cancelled', $remarks);
    }

    public function complete(): void
    {
        $event = $this->booking->event;

        if ($event && $event->schedules()->whereRaw('COALESCE(teardown_end_datetime, end_datetime) > ?', [now()])->exists()) {
            throw new HttpException(422, 'Cannot complete venue booking before the event has ended.');
        }

        if ($this->booking->end_datetime && $this->booking->end_datetime->gt(now())) {
            throw new HttpException(422, 'Cannot complete venue booking before the booking end time has passed.');
        }

        $this->transitionTo('completed');
    }
}
