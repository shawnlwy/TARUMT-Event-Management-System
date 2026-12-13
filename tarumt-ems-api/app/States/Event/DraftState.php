<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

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
