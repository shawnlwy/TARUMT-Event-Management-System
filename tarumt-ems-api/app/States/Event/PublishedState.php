<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\States\Event;

use Symfony\Component\HttpKernel\Exception\HttpException;

class PublishedState extends EventState
{
    public function cancel(string $reason): void
    {
        $this->transitionTo('cancelled', ['cancellation_reason' => $reason], $reason);
    }

    public function complete(): void
    {
        $this->completeIfEligible();
    }

    public function suspend(string $reason): void
    {
        if ($this->event->registrations()->whereIn('status', ['registered', 'waitlisted'])->exists()) {
            throw new HttpException(422, 'Cannot suspend a published event that already has registered participants.');
        }

        $this->suspendWithRelease($reason);
    }
}
