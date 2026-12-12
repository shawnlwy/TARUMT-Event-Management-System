<?php

namespace App\States\Event;

class PublishedState extends EventState
{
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