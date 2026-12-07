<?php

namespace App\States\Event;

use App\Models\Event;
use Symfony\Component\HttpKernel\Exception\HttpException;

abstract class EventState
{
    public function __construct(protected Event $event) {}

    public function submit(): void
    {
        throw new HttpException(422, "Cannot submit an event while its status is '{$this->event->status}'.");
    }

    public function review(string $decision, ?string $remarks, int $adminId): void
    {
        throw new HttpException(422, "Cannot review an event while its status is '{$this->event->status}'.");
    }

    public function publish(): void
    {
        throw new HttpException(422, "Cannot publish an event while its status is '{$this->event->status}'.");
    }

    public function cancel(string $reason): void
    {
        throw new HttpException(422, "Cannot cancel an event while its status is '{$this->event->status}'.");
    }
}