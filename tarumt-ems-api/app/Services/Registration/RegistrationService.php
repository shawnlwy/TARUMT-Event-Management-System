<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.2 Registration Management & Cancellation
 *           2.3 Waiting List Management
 *           2.5 Participant & Capacity Management
 * Purpose:  Business rules: register, cancel, waiting list (promote, renumber, freeze), walk-ins, capacity, ticket reissue.
 */

namespace App\Services\Registration;

use App\Exceptions\RegistrationException;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\User;
use App\Notifications\RegistrationStatusChanged;
use App\Services\QrCode\QrCodeGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Core business logic for Module 4's registration functions: Event
 * Registration, Registration Management & Cancellation, Event Capacity
 * Management and Waiting List Management — built entirely on the shared
 * `event_registrations` schema (status registered/waitlisted/cancelled +
 * waitlist_position), with no extra columns.
 *
 *   register ─┬─> registered ───────────────────────────> cancelled
 *             └─> waitlisted ──(a seat frees up)──> registered
 *                    └─(leave the queue)──> cancelled
 *
 * Security note (mitigates threat #2 — race condition on capacity): every
 * state change runs inside a DB transaction that first takes a
 * `lockForUpdate()` row lock on the *event*. Concurrent registrations,
 * cancellations and capacity changes for the same event are serialised by
 * the database, so seats can never be double-allocated and queue positions
 * can never collide. The lock order is always event → registration, so two
 * operations can't deadlock on each other.
 */
class RegistrationService
{
    /**
     * Cancellation policy: an attendee can give up a confirmed seat freely
     * until this many hours before the event starts. After that, a late
     * cancellation can't realistically be refilled from the waiting list
     * (people need notice to attend), so the seat is locked in and only the
     * organiser can release it. Leaving the waiting list is always allowed —
     * that costs nobody a seat.
     */
    public const CANCELLATION_CUTOFF_HOURS = 24;

    /*
     * The waiting list freezes at the same moment: from 24 hours before the
     * event, nobody is moved into a seat automatically any more. Someone
     * handed a seat at the last minute couldn't cancel it themselves (the
     * cutoff above has passed) and often can't come at such short notice,
     * so the seat would just go to waste. Instead, seats that free up
     * inside those 24 hours are given out at the door by the organiser
     * (registerWalkIn) — to whoever from the waiting list turns up first,
     * or to a walk-in.
     */

    /** @var array<int, array{User, RegistrationStatusChanged}> */
    private array $pendingNotifications = [];

    public function __construct(private QrCodeGenerator $qrCodeGenerator)
    {
    }

    // ------------------------------------------------------------------
    // Eligibility / preview
    // ------------------------------------------------------------------

    /**
     * What *would* happen if this user registered now — lets the
     * registration page say up front whether they'll get a seat or join the
     * queue (and at what position), and warn about timetable clashes before
     * they confirm, not after.
     */
    public function preview(Event $event, User $user): array
    {
        $reasons = $this->blockingReasons($event, $user);
        $seatsLeft = $this->seatsLeft($event);
        $waiting = $this->queueLength($event->id);
        $getsSeat = ($seatsLeft === null || $seatsLeft > 0) && $waiting === 0;

        return [
            'eligible' => $reasons === [],
            'reasons' => $reasons,
            'outcome' => $reasons === [] ? ($getsSeat ? 'confirmed' : 'waitlisted') : null,
            'projected_position' => $getsSeat ? null : $waiting + 1,
            'seats_left' => $seatsLeft,
            'waiting_count' => $waiting,
            'queue_frozen' => $this->queueFrozen($event),
            'clashes' => $this->clashesFor($event, $user),
        ];
    }

    /** @return string[] human-readable reasons this user can't register right now (empty = eligible) */
    public function blockingReasons(Event $event, User $user): array
    {
        $reasons = [];

        if (! $this->takesRegistrations($event)) {
            return ["This event doesn't take registrations. Just turn up on the day."];
        }

        if ($event->status !== 'published') {
            $reasons[] = 'This event is not open for registration.';
        }

        if ($event->registration_deadline && $event->registration_deadline->isPast()) {
            $reasons[] = 'The registration deadline for this event has passed.';
        }

        $start = $this->firstSessionStart($event);
        if ($start && $start->isPast()) {
            $reasons[] = 'This event has already started.';
        }

        // Second line of defence behind the route's role middleware.
        if ($user->hasRole('admin')) {
            $reasons[] = 'Admin accounts manage events and cannot register as attendees.';
        }

        if ($event->isRunBy($user)) {
            $reasons[] = "You're organising this event, so you can't register as an attendee.";
        }

        $existing = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->where('status', '!=', 'cancelled')
            ->first();

        if ($existing) {
            $reasons[] = $existing->status === 'waitlisted'
                ? "You're already in the waiting list for this event."
                : 'You are already registered for this event.';
        }

        return $reasons;
    }

    /**
     * Sessions of this event that overlap a session of another event the
     * user already holds a seat for. A student can't physically be in two
     * places at once; this lets them decide knowingly rather than finding
     * out on the day.
     */
    public function clashesFor(Event $event, User $user): array
    {
        $mySessions = $event->schedules()->get();
        if ($mySessions->isEmpty()) {
            return [];
        }

        $otherEventIds = EventRegistration::where('user_id', $user->id)
            ->where('event_id', '!=', $event->id)
            ->where('status', 'registered')
            ->pluck('event_id');

        if ($otherEventIds->isEmpty()) {
            return [];
        }

        $otherSessions = EventSchedule::whereIn('event_id', $otherEventIds)->with('event:id,title')->get();

        $clashes = [];
        foreach ($mySessions as $mine) {
            foreach ($otherSessions as $theirs) {
                if ($mine->start_datetime < $theirs->end_datetime && $mine->end_datetime > $theirs->start_datetime) {
                    $clashes[] = [
                        'session_title' => $mine->session_title,
                        'other_event_id' => $theirs->event_id,
                        'other_event_title' => $theirs->event?->title,
                        'other_session_title' => $theirs->session_title,
                        'other_start' => $theirs->start_datetime,
                        'other_end' => $theirs->end_datetime,
                    ];
                }
            }
        }

        return $clashes;
    }

    // ------------------------------------------------------------------
    // Register
    // ------------------------------------------------------------------

    /**
     * Register the user, or place them on the waiting list if the event is
     * full. Re-registering after a cancellation reuses the same row (unique
     * event_id+user_id constraint).
     */
    public function register(Event $event, User $user, bool $acknowledgeClash = false): EventRegistration
    {
        $registration = DB::transaction(function () use ($event, $user, $acknowledgeClash) {
            $this->pendingNotifications = [];
            $event = Event::whereKey($event->id)->lockForUpdate()->firstOrFail();

            if ($reasons = $this->blockingReasons($event, $user)) {
                throw new RegistrationException($reasons[0]);
            }

            if ($this->clashesFor($event, $user) !== [] && ! $acknowledgeClash) {
                throw new RegistrationException(
                    'This event clashes with another event you are registered for. Confirm you still want to register.',
                    'acknowledge_clash',
                );
            }

            $seatsLeft = $this->seatsLeft($event);
            // Fairness: even if a seat is technically free (e.g. capacity
            // was just raised), a newcomer never jumps ahead of people
            // already waiting.
            $getsSeat = ($seatsLeft === null || $seatsLeft > 0) && $this->queueLength($event->id) === 0;

            $attributes = [
                'qr_token' => $this->qrCodeGenerator->generateToken(),
                'status' => $getsSeat ? 'registered' : 'waitlisted',
                'waitlist_position' => $getsSeat ? null : $this->queueLength($event->id) + 1,
                'registered_at' => now(),
                'cancelled_at' => null,
            ];

            $existing = EventRegistration::where('event_id', $event->id)->where('user_id', $user->id)->first();

            if ($existing) {
                // Attendance from a *previous* registration cycle must not
                // carry over to the new one.
                $existing->attendanceLogs()->delete();
                $existing->update($attributes);
                $registration = $existing;
            } else {
                $registration = EventRegistration::create($attributes + [
                    'event_id' => $event->id,
                    'user_id' => $user->id,
                ]);
            }

            $this->queueNotification($user, $registration, $getsSeat ? 'confirmed' : 'waitlisted');

            return $registration;
        });

        $this->flushNotifications();

        return $registration->refresh();
    }

    // ------------------------------------------------------------------
    // Cancel / leave queue / organizer removal
    // ------------------------------------------------------------------

    public function cancel(EventRegistration $registration, User $actor): EventRegistration
    {
        $result = DB::transaction(function () use ($registration, $actor) {
            $this->pendingNotifications = [];
            $event = Event::whereKey($registration->event_id)->lockForUpdate()->firstOrFail();
            $registration = EventRegistration::whereKey($registration->id)->lockForUpdate()->firstOrFail();

            if ($registration->status === 'cancelled') {
                throw new RegistrationException('This registration is already cancelled.');
            }

            if ($registration->attendanceLogs()->exists()) {
                throw new RegistrationException('This attendee has already checked in, so the registration can no longer be cancelled.');
            }

            $isOwner = $actor->id === $registration->user_id;
            $cutoff = $this->cancellableUntil($event);

            // Once the event is over (or called off), its participant list is
            // the record the attendance report is built on. Removing a no-show
            // afterwards would quietly raise the attendance rate, so the
            // organiser can only remove people while the event is running.
            if (! $isOwner && ! $this->isRunning($event)) {
                throw new RegistrationException($event->status === 'cancelled'
                    ? 'This event has been cancelled, so its participant list can no longer be changed.'
                    : 'This event has ended, so its participant list is final and no one can be removed.');
            }

            // If the event itself was called off, no deadline applies — the
            // attendee is always free to clear it from their list.
            if ($isOwner && $registration->status === 'registered' && $cutoff && $cutoff->isPast()
                && $event->status !== 'cancelled') {
                throw new RegistrationException(
                    'Cancellations closed '.self::CANCELLATION_CUTOFF_HOURS.' hours before the event started ('
                    .$cutoff->timezone('Asia/Kuala_Lumpur')->format('j M Y, g:i A')
                    ."). If you can't attend, please contact the organiser."
                );
            }

            $wasConfirmed = $registration->status === 'registered';

            $registration->update([
                'status' => 'cancelled',
                'cancelled_at' => now(),
                'waitlist_position' => null,
            ]);

            // Either way the attendee hears about it: a confirmation when
            // they cancelled, a notice when the organiser removed them.
            $this->queueNotification($registration->user, $registration, $isOwner ? 'cancelled' : 'removed');

            if ($wasConfirmed) {
                $this->promoteFromQueue($event);
            } else {
                $this->renumberQueue($event->id);
            }

            return $registration;
        });

        $this->flushNotifications();

        return $result->refresh();
    }

    // ------------------------------------------------------------------
    // At the door (organizer)
    // ------------------------------------------------------------------

    /**
     * Someone turns up without having registered. If there's a free seat
     * the organiser can add them on the spot — even after online
     * registration has closed or the event has started, which is exactly
     * when walk-ins happen. What it never does is overbook: a full event
     * stays full, and nobody already waiting is skipped.
     */
    public function registerWalkIn(Event $event, User $attendee): EventRegistration
    {
        $registration = DB::transaction(function () use ($event, $attendee) {
            $this->pendingNotifications = [];
            $event = Event::whereKey($event->id)->lockForUpdate()->firstOrFail();

            if (! $this->isRunning($event)) {
                throw new RegistrationException('This event has ended or been cancelled, so no one can be added.');
            }
            if (! $this->takesRegistrations($event)) {
                throw new RegistrationException("This event doesn't take registrations, so there's no list to add anyone to.");
            }
            if ($attendee->hasRole('admin')) {
                throw new RegistrationException('Admin accounts cannot be registered as attendees.', 'university_id');
            }
            if ($event->isRunBy($attendee)) {
                throw new RegistrationException("That's the event's own organiser.", 'university_id');
            }
            // A suspended account can't register online (account.active
            // middleware), so it can't be added at the door either.
            if ($attendee->status !== 'active') {
                throw new RegistrationException(
                    "{$attendee->full_name}'s account is {$attendee->status}, so they can't be added. They need to contact an administrator.",
                    'university_id',
                );
            }

            $existing = EventRegistration::where('event_id', $event->id)->where('user_id', $attendee->id)->first();
            if ($existing?->status === 'registered') {
                throw new RegistrationException("{$attendee->full_name} already has a seat.", 'university_id');
            }

            $seatsLeft = $this->seatsLeft($event);
            if ($seatsLeft !== null && $seatsLeft <= 0) {
                throw new RegistrationException(
                    $existing?->status === 'waitlisted'
                        ? "{$attendee->full_name} is #{$existing->waitlist_position} on the waiting list, but every seat is taken."
                        : 'The event is full. A walk-in can only take a free seat.',
                    'university_id',
                );
            }

            // Before the freeze the waiting list still moves by itself, so a
            // free seat already belongs to the person at the front of it.
            // Once frozen, free seats are given out here, at the door.
            if (! $this->queueFrozen($event)) {
                if ($existing?->status === 'waitlisted') {
                    throw new RegistrationException("{$attendee->full_name} is #{$existing->waitlist_position} on the waiting list and will get the next free seat automatically.", 'university_id');
                }
                if ($this->queueLength($event->id) > 0) {
                    throw new RegistrationException("People on the waiting list come first, so a walk-in can't take a seat yet.", 'university_id');
                }
            }

            $attributes = [
                'qr_token' => $this->qrCodeGenerator->generateToken(),
                'status' => 'registered',
                'waitlist_position' => null,
                'registered_at' => now(),
                'cancelled_at' => null,
            ];

            if ($existing) {
                $existing->attendanceLogs()->delete();
                $existing->update($attributes);
                $registration = $existing;
            } else {
                $registration = EventRegistration::create($attributes + ['event_id' => $event->id, 'user_id' => $attendee->id]);
            }

            // Someone from the frozen waiting list who turned up took the
            // seat: close the gap they left in the queue.
            $this->renumberQueue($event->id);

            $this->queueNotification($attendee, $registration, 'confirmed');

            return $registration;
        });

        $this->flushNotifications();

        return $registration->refresh();
    }

    /**
     * Replace a ticket's QR code — e.g. a screenshot of it was shared. The
     * old code stops working the moment the new one is issued.
     */
    public function reissueTicket(EventRegistration $registration): EventRegistration
    {
        if ($registration->status !== 'registered') {
            throw new RegistrationException('Only a confirmed seat has a ticket to replace.');
        }
        if (! $this->isRunning($registration->event)) {
            throw new RegistrationException('This event has ended or been cancelled, so its tickets can no longer be replaced.');
        }

        $registration->update(['qr_token' => $this->qrCodeGenerator->generateToken()]);

        return $registration->refresh();
    }

    // ------------------------------------------------------------------
    // Capacity management (organizer)
    // ------------------------------------------------------------------

    /**
     * Change how many seats the event has. It can't go below the seats
     * already confirmed — that would mean silently un-booking people. Any
     * seats added go to the waiting list first, in order, never to whoever
     * registers next.
     */
    public function changeCapacity(Event $event, int $capacity): Event
    {
        $result = DB::transaction(function () use ($event, $capacity) {
            $this->pendingNotifications = [];
            $event = Event::whereKey($event->id)->lockForUpdate()->firstOrFail();

            if (! $this->isRunning($event)) {
                throw new RegistrationException(
                    'This event has ended or been cancelled, so its seats can no longer be changed.',
                    'max_capacity',
                );
            }
            if (! $this->takesRegistrations($event)) {
                throw new RegistrationException("This event doesn't take registrations, so it has no seats to change.", 'max_capacity');
            }

            $confirmed = EventRegistration::where('event_id', $event->id)->where('status', 'registered')->count();

            if ($capacity !== 0 && $capacity < $confirmed) {
                throw new RegistrationException(
                    "{$confirmed} seats are already confirmed, so capacity can't go below {$confirmed}.",
                    'max_capacity',
                );
            }

            $event->update(['max_capacity' => $capacity]);
            $this->promoteFromQueue($event);

            return $event;
        });

        $this->flushNotifications();

        return $result->refresh();
    }

    // ------------------------------------------------------------------
    // Queue view
    // ------------------------------------------------------------------

    /**
     * Everything the attendee's "where am I in line" screen needs — and
     * nothing about anyone else in the queue except how many there are.
     */
    public function queueSnapshot(EventRegistration $registration): array
    {
        $registration->refresh()->load('event');
        $event = $registration->event;

        return [
            'registration_id' => $registration->id,
            'status' => $registration->status,
            'position' => $registration->waitlist_position,
            'ahead' => $registration->waitlist_position ? $registration->waitlist_position - 1 : null,
            'waiting_count' => $this->queueLength($event->id),
            'max_capacity' => $event->max_capacity,
            'registered_count' => EventRegistration::where('event_id', $event->id)->where('status', 'registered')->count(),
            'seats_left' => $this->seatsLeft($event),
            'queue_frozen' => $this->queueFrozen($event),
            'queue_frozen_at' => $this->cancellableUntil($event),
            'server_time' => now(),
        ];
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    /**
     * Module 2 lets an organiser set an event up as open to all, with no
     * registration (requires_registration = false). Module 4 then has no
     * seats, queue or tickets to manage for it.
     */
    public function takesRegistrations(Event $event): bool
    {
        return (bool) ($event->requires_registration ?? true);
    }

    /** null = unlimited capacity: Module 2 stores that as null, older rows as 0. */
    public function seatsLeft(Event $event): ?int
    {
        if (! $event->max_capacity) {
            return null;
        }

        $taken = EventRegistration::where('event_id', $event->id)->where('status', 'registered')->count();

        return max(0, $event->max_capacity - $taken);
    }

    public function firstSessionStart(Event $event): ?Carbon
    {
        $start = $event->schedules()->min('start_datetime');

        return $start ? Carbon::parse($start) : null;
    }

    /** Last moment an attendee can cancel a confirmed seat themselves (null = no date yet, always allowed). */
    public function cancellableUntil(Event $event): ?Carbon
    {
        return $this->firstSessionStart($event)?->copy()->subHours(self::CANCELLATION_CUTOFF_HOURS);
    }

    /**
     * From 24 hours before the first session (the same moment the
     * cancellation cutoff passes) the waiting list stops moving by itself.
     * An event without a date never freezes.
     */
    public function queueFrozen(Event $event): bool
    {
        $cutoff = $this->cancellableUntil($event);

        return $cutoff !== null && $cutoff->isPast();
    }

    /** Fill every free seat from the front of the queue (caller holds the event lock), then close the gaps. */
    private function promoteFromQueue(Event $event): void
    {
        // A seat freed after the event is over (an organiser tidying up
        // no-shows) or on a cancelled event must not "give" anyone a seat
        // and email them about an event they can no longer attend. Nor, once
        // the waiting list has frozen (24 h before), a seat they couldn't
        // give back — those seats are handed out at the door instead.
        if (! $this->isRunning($event) || $this->queueFrozen($event)) {
            $this->renumberQueue($event->id);

            return;
        }

        while (true) {
            $seatsLeft = $this->seatsLeft($event);
            if ($seatsLeft !== null && $seatsLeft <= 0) {
                break;
            }

            $next = EventRegistration::where('event_id', $event->id)
                ->where('status', 'waitlisted')
                ->orderBy('waitlist_position')
                ->with('user')
                ->first();

            if (! $next) {
                break;
            }

            $next->update(['status' => 'registered', 'waitlist_position' => null]);
            $this->queueNotification($next->user, $next, 'promoted');
        }

        $this->renumberQueue($event->id);
    }

    /** Published and not yet finished: the only state in which seats still change hands. */
    public function isRunning(Event $event): bool
    {
        if ($event->status !== 'published') {
            return false;
        }

        $lastEnd = $event->schedules()->max('end_datetime');

        return ! ($lastEnd && Carbon::parse($lastEnd)->isPast());
    }

    /** Close gaps in the queue: 1, 2, 3 … */
    private function renumberQueue(int $eventId): void
    {
        EventRegistration::where('event_id', $eventId)
            ->where('status', 'waitlisted')
            ->orderBy('waitlist_position')
            ->get()
            ->values()
            ->each(function (EventRegistration $r, int $index) {
                if ($r->waitlist_position !== $index + 1) {
                    $r->update(['waitlist_position' => $index + 1]);
                }
            });
    }

    private function queueLength(int $eventId): int
    {
        return EventRegistration::where('event_id', $eventId)->where('status', 'waitlisted')->count();
    }

    /**
     * Notifications are only sent once the transaction has committed — an
     * email saying "you've got a seat" must never go out for a change that
     * was then rolled back.
     */
    private function queueNotification(?User $user, EventRegistration $registration, string $kind): void
    {
        if ($user) {
            $this->pendingNotifications[] = [$user, new RegistrationStatusChanged($registration->id, $kind)];
        }
    }

    private function flushNotifications(): void
    {
        $pending = $this->pendingNotifications;
        $this->pendingNotifications = [];

        foreach ($pending as [$user, $notification]) {
            try {
                $user->notify($notification);
            } catch (\Throwable $e) {
                // A mail outage must not undo a registration that already
                // succeeded — the attendee can still see it in the app.
                report($e);
            }
        }
    }
}
