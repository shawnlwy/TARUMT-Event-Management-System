<?php

namespace App\States\Event;

class RevisionRequestedState extends EventState
{
    public function submit(): void
    {
        $this->submitIfEligible();
    }

    public function cancel(string $reason): void
    {
        $this->event->update([
            'status'              => 'cancelled',
            'cancellation_reason' => $reason,
        ]);
    }
}
