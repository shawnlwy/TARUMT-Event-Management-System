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
        $this->transitionTo('cancelled', ['cancellation_reason' => $reason], $reason);
    }
}
