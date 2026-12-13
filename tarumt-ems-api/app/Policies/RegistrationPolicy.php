<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.2 Registration Management & Cancellation
 *           2.4 QR Code Ticket Generation
 *           2.5 Participant & Capacity Management
 * Purpose:  Who may view/cancel a registration, see a ticket, see participants or manage an event.
 */

namespace App\Policies;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use App\Services\EventStaff\EventStaffService;

/**
 * Who may view/cancel a registration, or manage the participant list of the
 * event it belongs to.
 *
 * Security note (mitigates threat #1 — broken access control / IDOR): without
 * this policy, any authenticated user could cancel or inspect *any*
 * registration by guessing its numeric id. Every registration endpoint in
 * EventRegistrationController authorizes through this policy instead of
 * trusting the route parameter alone.
 */
class RegistrationPolicy
{
    /**
     * Viewing a registration and its place in the queue: the attendee, or
     * an admin looking into a problem (read-only).
     */
    public function manage(User $user, EventRegistration $registration): bool
    {
        return $user->id === $registration->user_id || $user->hasRole('admin');
    }

    /**
     * The ticket itself (QR code, calendar file): the attendee only. The QR
     * token is what admits someone at the door, so nobody else — not even
     * an admin — needs to hold it.
     */
    public function viewTicket(User $user, EventRegistration $registration): bool
    {
        return $user->id === $registration->user_id;
    }

    /**
     * Cancelling: the attendee themselves, or the event's own organizer
     * removing a participant (no-show, duplicate, misconduct). Admins
     * oversee but don't change another organizer's participant list.
     */
    public function cancel(User $user, EventRegistration $registration): bool
    {
        return $user->id === $registration->user_id
            || $registration->event->isRunBy($user);
    }

    /**
     * Reading an event's participant list: its organizer, an admin
     * (read-only), or staff approved for the event (to check people in by
     * hand — names and IDs only, no contact details).
     */
    public function viewParticipants(User $user, Event $event): bool
    {
        return $event->canBeManagedBy($user)
            || EventStaffService::isApprovedStaff($user, $event);
    }

    /** Exporting the roster (contact details included): its organizer, or an admin. */
    public function exportParticipants(User $user, Event $event): bool
    {
        return $event->canBeManagedBy($user);
    }

    /** Changing an event's registration settings (capacity): its organizer only. */
    public function manageEvent(User $user, Event $event): bool
    {
        return $event->isRunBy($user);
    }
}
