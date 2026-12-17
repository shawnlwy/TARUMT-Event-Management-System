<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\States\Event;

use App\Models\Event;
use App\Models\EventStatusChange;
use App\Models\User;
use Illuminate\Support\Facades\DB;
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

    public function suspend(string $reason): void
    {
        throw new HttpException(422, "Cannot suspend an event while its status is '{$this->event->status}'.");
    }

    protected function transitionTo(string $status, array $attributes = [], ?string $remarks = null, ?int $actorId = null): void
    {
        $this->event->getConnection()->transaction(function () use ($status, $attributes, $remarks, $actorId) {
            $current = $this->event->newQuery()->lockForUpdate()->findOrFail($this->event->getKey());
            abort_if($current->status !== $this->event->getRawOriginal('status'), 409, 'The event status changed. Refresh and try again.');

            $actorId ??= auth()->id();
            $actor = $actorId === null ? null : User::find($actorId);

            $this->event->update(['status' => $status] + $attributes);
            EventStatusChange::create([
                'event_id' => $current->id,
                'event_title' => $current->title,
                'actor_id' => $actor?->id,
                'actor_name' => $actor?->full_name,
                'previous_status' => $current->status,
                'new_status' => $status,
                'remarks' => $remarks,
            ]);
        });
    }

    protected function submitIfEligible(): void
    {
        if (!$this->event->category_id) {
            abort(422, 'Please select a category before submitting for approval.');
        }

        if (trim((string) $this->event->title) === '') {
            abort(422, 'Please enter an event title before submitting for approval.');
        }

        if (mb_strlen(trim((string) $this->event->description)) < 20) {
            abort(422, 'Description must be at least 20 characters before submitting for approval.');
        }

        $schedules = $this->event->schedules()->get();
        if ($schedules->isEmpty()) {
            abort(422, 'Please add at least one schedule session before submitting for approval.');
        }

        foreach ($schedules as $s) {
            if (trim((string) $s->session_title) === '' || !$s->start_datetime || !$s->end_datetime) {
                abort(422, 'Every schedule session must have a title, start time, and end time before submitting.');
            }
            if ($s->start_datetime->lte(now())) {
                abort(422, 'Every schedule start time must be in the future before submitting.');
            }
            if ($s->end_datetime->lte($s->start_datetime)) {
                abort(422, 'Every schedule end time must be after its start time.');
            }
        }

        $this->transitionTo('pending_approval');
    }

    protected function suspendWithRelease(string $reason): void
    {
        DB::transaction(function () use ($reason) {
            $this->transitionTo('suspended', ['suspension_reason' => $reason], $reason);
            $this->releaseVenuesAndPendingResources("Released due to event suspension: {$reason}");
        });
    }

    /**
     * Cancel an event and release what it was holding, the same way suspending does.
     * Without this the venue stays blocked: venue availability only looks at the booking's own status.
     */
    protected function cancelWithRelease(string $reason): void
    {
        DB::transaction(function () use ($reason) {
            $this->transitionTo('cancelled', ['cancellation_reason' => $reason], $reason);
            $this->releaseVenuesAndPendingResources("Released due to event cancellation: {$reason}");
        });
    }

    /**
     * Cancel the event's pending/approved venue bookings and reject its still-pending resource requests.
     * Items already collected stay on the normal return flow.
     */
    private function releaseVenuesAndPendingResources(string $note): void
    {
        $note = mb_substr($note, 0, 500); // venue booking remarks are limited to 500 characters

        $bookings = $this->event->venueBookings()
            ->whereIn('status', ['pending', 'approved'])
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        foreach ($bookings as $booking) {
            $booking->state()->cancel($note);
        }

        $this->event->resourceAllocations()
            ->where('status', 'pending')
            ->update([
                'status'            => 'rejected',
                'quantity_approved' => 0,
            ]);
    }

    protected function completeIfEligible(): void
    {
        if (!$this->event->schedules()->exists()) {
            throw new HttpException(422, 'Cannot complete an event without any schedules.');
        }

        if ($this->event->schedules()->whereRaw('COALESCE(teardown_end_datetime, end_datetime) > ?', [now()])->exists()) {
            throw new HttpException(422, 'Cannot complete an event before all scheduled sessions and teardown windows have ended.');
        }

        if ($this->event->venueBookings()->whereIn('status', ['pending', 'approved'])->exists()) {
            throw new HttpException(422, 'Cannot complete an event until all venue bookings are completed (or cancelled/withdrawn/rejected).');
        }

        if ($this->event->resourceAllocations()->whereIn('status', ['pending', 'approved', 'collected', 'returned_pending', 'missing_pending'])->exists()) {
            throw new HttpException(422, 'Cannot complete an event until all allocated resources are returned and confirmed (or confirmed missing).');
        }

        $this->transitionTo('completed');
    }
}
