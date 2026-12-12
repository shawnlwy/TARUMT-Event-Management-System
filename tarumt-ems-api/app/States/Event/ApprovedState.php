<?php

namespace App\States\Event;

class ApprovedState extends EventState
{
    public function publish(): void
    {
        if (!$this->event->bannerImages()->exists()) {
            abort(422, 'Please upload at least one banner image before publishing this event.');
        }

        if ($this->event->requires_venue && !$this->event->venueBookings()->where('status', 'approved')->exists()) {
            abort(422, 'Please book and get an approved venue before publishing this event.');
        }

        $this->event->update([
            'status'       => 'published',
            'published_at' => now(),
        ]);
    }

    public function cancel(string $reason): void
    {
        $this->event->update([
            'status'              => 'cancelled',
            'cancellation_reason' => $reason,
        ]);
    }

    public function complete(): void
    {
        $this->completeIfEligible();
    }

    public function suspend(string $reason): void
    {
        $this->suspendWithRelease($reason);
    }
}