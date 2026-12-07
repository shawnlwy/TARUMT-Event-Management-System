<?php

namespace App\States\Event;

class DraftState extends EventState
{
    public function submit(): void
    {
        if ($this->event->schedules()->count() === 0) {
            abort(422, 'Please add at least one schedule session before submitting for approval.');
        }

        $this->event->update(['status' => 'pending_approval']);
    }

    public function cancel(string $reason): void
    {
        $this->event->update([
            'status'              => 'cancelled',
            'cancellation_reason' => $reason,
        ]);
    }
}