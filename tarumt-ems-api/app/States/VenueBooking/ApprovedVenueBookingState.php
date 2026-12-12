<?php

namespace App\States\VenueBooking;

class ApprovedVenueBookingState extends VenueBookingState
{
    public function cancel(?string $remarks = null): void
    {
        $this->booking->update([
            'status'  => 'cancelled',
            'remarks' => $remarks ?? $this->booking->remarks,
        ]);
    }
}
