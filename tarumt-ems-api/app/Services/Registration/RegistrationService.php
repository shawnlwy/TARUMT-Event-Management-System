<?php

namespace App\Services\Registration;

use App\Exceptions\RegistrationException;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use App\Services\QrCode\QrCodeGenerator;
use Illuminate\Support\Facades\DB;

/**
 * Core business logic for Module 4's registration functions: Event
 * Registration, Registration Management & Cancellation, Event Capacity
 * Management and Waiting List Management.
 *
 * Security note (mitigates threat #2 — race condition on capacity): both
 * register() and cancel() run inside a DB transaction that takes a
 * `lockForUpdate()` row lock on the *event* itself before counting existing
 * registrations. Two concurrent requests for the same event are therefore
 * serialised by the database — the second request's count always reflects
 * the first request's insert — so the event can never end up with more
 * `registered` rows than max_capacity. Without the lock, both requests could
 * read "1 seat left" at the same time and both insert, over-booking the
 * event.
 */
class RegistrationService
{
    public function __construct(private QrCodeGenerator $qrCodeGenerator)
    {
    }

    /**
     * Register the user for the event, or place them on the waiting list if
     * it is full. Re-registering after a cancellation reuses the same row
     * (the schema has a unique (event_id, user_id) constraint).
     */
    public function register(Event $event, User $user): EventRegistration
    {
        return DB::transaction(function () use ($event, $user) {
            // Lock the event row so concurrent register() calls for the same
            // event are processed one at a time (see class docblock).
            $event = Event::where('id', $event->id)->lockForUpdate()->first();

            if ($event->status !== 'published') {
                throw new RegistrationException('This event is not open for registration.');
            }

            if ($event->registration_deadline && $event->registration_deadline->isPast()) {
                throw new RegistrationException('The registration deadline for this event has passed.');
            }

            $existing = EventRegistration::where('event_id', $event->id)
                ->where('user_id', $user->id)
                ->first();

            if ($existing && $existing->status !== 'cancelled') {
                throw new RegistrationException('You are already registered for this event.');
            }

            $registeredCount = EventRegistration::where('event_id', $event->id)
                ->where('status', 'registered')
                ->count();

            $hasCapacity = $event->max_capacity === 0 || $registeredCount < $event->max_capacity;

            $attributes = [
                'qr_token' => $this->qrCodeGenerator->generateToken(),
                'status' => $hasCapacity ? 'registered' : 'waitlisted',
                'waitlist_position' => $hasCapacity ? null : $this->nextWaitlistPosition($event->id),
                'registered_at' => now(),
                'cancelled_at' => null,
            ];

            if ($existing) {
                $existing->update($attributes);

                return $existing->refresh();
            }

            return EventRegistration::create($attributes + [
                'event_id' => $event->id,
                'user_id' => $user->id,
            ]);
        });
    }

    /**
     * Cancel a registration. If it held a confirmed seat, the longest-waiting
     * waitlisted registrant is automatically promoted into that seat.
     */
    public function cancel(EventRegistration $registration): EventRegistration
    {
        return DB::transaction(function () use ($registration) {
            $registration = EventRegistration::where('id', $registration->id)->lockForUpdate()->first();

            if ($registration->status === 'cancelled') {
                throw new RegistrationException('This registration is already cancelled.');
            }

            // Lock the event too, matching register()'s lock order, so a
            // cancel can't race with a concurrent register for the same event.
            Event::where('id', $registration->event_id)->lockForUpdate()->first();

            $wasConfirmed = $registration->status === 'registered';

            $registration->update([
                'status' => 'cancelled',
                'cancelled_at' => now(),
                'waitlist_position' => null,
            ]);

            if ($wasConfirmed) {
                $this->promoteNextWaitlisted($registration->event_id);
            }

            return $registration->refresh();
        });
    }

    /** Move the longest-waiting registrant into the freed seat, then re-sequence the rest. */
    private function promoteNextWaitlisted(int $eventId): void
    {
        $next = EventRegistration::where('event_id', $eventId)
            ->where('status', 'waitlisted')
            ->orderBy('waitlist_position')
            ->first();

        if (! $next) {
            return;
        }

        $next->update(['status' => 'registered', 'waitlist_position' => null]);

        EventRegistration::where('event_id', $eventId)
            ->where('status', 'waitlisted')
            ->orderBy('waitlist_position')
            ->get()
            ->values()
            ->each(fn (EventRegistration $r, int $index) => $r->update(['waitlist_position' => $index + 1]));
    }

    private function nextWaitlistPosition(int $eventId): int
    {
        return 1 + (int) EventRegistration::where('event_id', $eventId)
            ->where('status', 'waitlisted')
            ->max('waitlist_position');
    }
}
