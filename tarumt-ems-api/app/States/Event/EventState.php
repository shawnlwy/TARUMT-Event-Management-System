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

    public function unsubmit(): void
    {
        throw new HttpException(422, "Cannot unsubmit an event while its status is '{$this->event->status}'.");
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

    public function complete(): void
    {
        throw new HttpException(422, "Cannot complete an event while its status is '{$this->event->status}'.");
    }

    public function delete(): void
    {
        throw new HttpException(422, "Only 'draft' events can be deleted.");
    }

    protected function completeIfEligible(): void
    {
        if (!$this->event->schedules()->exists()) {
            throw new HttpException(422, 'Cannot complete an event without any schedules.');
        }

        if ($this->event->schedules()->whereRaw('COALESCE(teardown_end_datetime, end_datetime) > ?', [now()])->exists()) {
            throw new HttpException(422, 'Cannot complete an event before all scheduled sessions and teardown windows have ended.');
        }

        if ($this->event->venueBookings()->whereIn('status', ['pending', 'approved'])->where('end_datetime', '>', now())->exists()) {
            throw new HttpException(422, 'Cannot complete an event while venue bookings have not ended.');
        }

        if ($this->event->resourceAllocations()->whereIn('status', ['pending', 'approved', 'collected', 'returned_pending', 'missing_pending'])->exists()) {
            throw new HttpException(422, 'Cannot complete an event until all allocated resources are returned and confirmed (or confirmed missing).');
        }

        $this->event->update(['status' => 'completed']);
    }
}