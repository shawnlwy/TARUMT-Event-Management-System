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

use App\Services\VenueBooking\VenueAvailability;
use Illuminate\Support\Facades\DB;

class PendingVenueBookingState extends VenueBookingState
{
    public function approve(int $adminId, ?string $remarks = null, ?array $confirmedConflictIds = null): array
    {
        return DB::transaction(function () use ($adminId, $remarks, $confirmedConflictIds) {
            $availability = app(VenueAvailability::class);
            $start = $this->booking->start_datetime->toImmutable()->setTimezone('Asia/Kuala_Lumpur');
            $end = $this->booking->end_datetime->toImmutable()->setTimezone('Asia/Kuala_Lumpur');
            $availability->validatePeriod($start, $end);
            $availability->requireBookableVenue($this->booking->venue_id, $start, $end);

            $conflicts = $availability->pendingConflicts($this->booking, lock: true);
            $conflictIds = $conflicts->modelKeys();
            if ($confirmedConflictIds !== null) {
                abort_if(array_diff($conflictIds, $confirmedConflictIds), 409, 'New conflicting bookings were found. Close this dialog and review the booking again.');
            }

            $this->transitionTo('approved', $remarks, $adminId);
            foreach ($conflicts as $conflict) {
                $conflict->state()->reject($adminId,
                    "Automatically rejected because approved booking #{$this->booking->id} overlaps this time for the same venue or a related parent or child venue.");
            }

            return $conflictIds;
        });
    }

    public function reject(int $adminId, ?string $remarks = null): void
    {
        $this->transitionTo('rejected', $remarks, $adminId);
    }

    public function cancel(?string $remarks = null): void
    {
        $this->transitionTo('cancelled', $remarks);
    }
}
