<?php

namespace App\States\VenueBooking;

use App\Services\VenueBooking\VenueAvailability;
use Illuminate\Support\Facades\DB;

class PendingVenueBookingState extends VenueBookingState
{
    public function approve(int $adminId, ?string $remarks = null): void
    {
        DB::transaction(function () use ($adminId, $remarks) {
            $availability = app(VenueAvailability::class);
            $start = $this->booking->start_datetime->toImmutable()->setTimezone('Asia/Kuala_Lumpur');
            $end = $this->booking->end_datetime->toImmutable()->setTimezone('Asia/Kuala_Lumpur');
            $availability->validatePeriod($start, $end);
            $availability->requireBookableVenue($this->booking->venue_id, $start, $end);

            $this->booking->update([
                'status'      => 'approved',
                'approved_by' => $adminId,
                'remarks'     => $remarks ?? $this->booking->remarks,
            ]);
        });
    }

    public function reject(int $adminId, ?string $remarks = null): void
    {
        $this->booking->update([
            'status'      => 'rejected',
            'approved_by' => $adminId,
            'remarks'     => $remarks ?? $this->booking->remarks,
        ]);
    }

    public function cancel(?string $remarks = null): void
    {
        $this->booking->update([
            'status'  => 'cancelled',
            'remarks' => $remarks ?? $this->booking->remarks,
        ]);
    }
}
