<?php

namespace App\Policies;

use App\Models\Event;
use App\Models\User;

/**
 * Who may check participants in / view attendance for a given event.
 *
 * Security note (mitigates threat #1): check-in is a privileged action — it
 * writes an authoritative attendance record. Restricting it to the event's
 * own organizer/staff/admin (not "any logged-in user") means a stolen or
 * guessed QR token is useless unless the scanner is also someone entitled to
 * run check-in for that specific event.
 */
class AttendancePolicy
{
    public function checkIn(User $user, Event $event): bool
    {
        return $user->id === $event->organizer_id
            || $user->hasRole('admin')
            || $user->hasRole('staff');
    }

    public function viewAttendance(User $user, Event $event): bool
    {
        return $this->checkIn($user, $event);
    }
}
