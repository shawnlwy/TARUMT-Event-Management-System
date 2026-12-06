<?php

namespace App\Policies;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;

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
    /** The participant who owns the registration, or an admin, may view/cancel it. */
    public function manage(User $user, EventRegistration $registration): bool
    {
        return $user->id === $registration->user_id || $user->hasRole('admin');
    }

    /** The event's organizer, or an admin, may manage its participant list. */
    public function manageEventParticipants(User $user, EventRegistration $registration): bool
    {
        return $this->manageEvent($user, $registration->event);
    }

    /** The event's organizer, or an admin, may view/manage that event's registrations. */
    public function manageEvent(User $user, Event $event): bool
    {
        return $user->id === $event->organizer_id || $user->hasRole('admin');
    }
}
