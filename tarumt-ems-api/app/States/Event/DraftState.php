<?php

namespace App\States\Event;

class DraftState extends EventState
{
    public function submit(): void
    {
        $this->submitIfEligible();
    }

    public function delete(): void
    {
        $this->event->delete();
    }
}
