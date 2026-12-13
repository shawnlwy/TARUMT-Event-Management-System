<?php

namespace App\States\VenueBooking;

use App\Models\VenueBooking;
use Symfony\Component\HttpKernel\Exception\HttpException;

abstract class VenueBookingState
{
    public function __construct(protected VenueBooking $booking) {}

    public function approve(int $adminId, ?string $remarks = null): void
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
