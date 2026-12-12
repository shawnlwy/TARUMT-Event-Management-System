<?php

namespace App\States\Event;

class ApprovedState extends EventState
{
    public function publish(): void
    {
        $this->event->update(['status' => 'published']);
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
}