<?php

namespace App\States\VenueBooking;

use App\Models\Venue;
use App\Services\VenueBookingService;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class PendingVenueBookingState extends VenueBookingState
{
    public function approve(int $adminId, ?string $remarks = null): void
    {
        DB::transaction(function () use ($adminId, $remarks) {
            $service    = app(VenueBookingService::class);
            $venue      = Venue::where('venue_id', $this->booking->venue_id)->firstOrFail();
            $relatedIds = $service->getHierarchyVenueIds($venue);

            Venue::whereIn('venue_id', $relatedIds)->lockForUpdate()->get();

            $service->ensureAvailableOrFail(
                $venue,
                Carbon::parse($this->booking->start_datetime),
                Carbon::parse($this->booking->end_datetime),
                $this->booking->id
            );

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
