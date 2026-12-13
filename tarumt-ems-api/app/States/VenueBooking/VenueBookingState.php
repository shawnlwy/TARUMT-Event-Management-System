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

use App\Models\User;
use App\Models\VenueBooking;
use App\Models\VenueStatusChange;
use Symfony\Component\HttpKernel\Exception\HttpException;

abstract class VenueBookingState
{
    public function __construct(protected VenueBooking $booking) {}

    protected function transitionTo(string $status, ?string $remarks = null, ?int $adminId = null): void
    {
        $attributes = ['status' => $status];
        if ($remarks !== null) {
            $attributes['remarks'] = $remarks;
        }
        if ($adminId !== null) {
            $attributes['approved_by'] = $adminId;
        }

        $actor = $adminId !== null ? User::find($adminId) : null;
        $this->booking->getConnection()->transaction(function () use ($status, $remarks, $attributes, $actor) {
            $current = $this->booking->newQuery()->lockForUpdate()->findOrFail($this->booking->getKey());
            abort_if($current->status !== $this->booking->getRawOriginal('status'), 409, 'The booking status changed. Refresh and try again.');

            VenueStatusChange::record($current, $status, $remarks, $actor);
            $this->booking->update($attributes);
        });
    }


    public function approve(int $adminId, ?string $remarks = null, ?array $confirmedConflictIds = null): array
    {
        throw new HttpException(422, "Cannot approve a venue booking while its status is '{$this->booking->status}'.");
    }

    public function reject(int $adminId, ?string $remarks = null): void
    {
        throw new HttpException(422, "Cannot reject a venue booking while its status is '{$this->booking->status}'.");
    }

    public function cancel(?string $remarks = null): void
    {
        throw new HttpException(422, "Cannot cancel a venue booking while its status is '{$this->booking->status}'.");
    }

    public function complete(): void
    {
        throw new HttpException(422, "Cannot complete a venue booking while its status is '{$this->booking->status}'.");
    }
}
