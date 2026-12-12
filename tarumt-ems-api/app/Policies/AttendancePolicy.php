<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 *           2.7 Attendance Tracking & Event Staff
 *           2.8 Attendance Report Generation
 * Purpose:  Who may check people in, undo a check-in, view attendance and view the report.
 */

namespace App\Policies;

use App\Models\Event;
use App\Models\User;
use App\Services\EventStaff\EventStaffService;

/**
 * Who may check participants in / view attendance for a given event.
 *
 * Security note (mitigates threat #1): check-in is a privileged action — it
 * writes an authoritative attendance record. Only the event's own organizer
 * (or the owner of its series, Event::isRunBy),
 * or a staff member that organizer approved for *this* event (event_staff),
 * may record it — not "any logged-in user", not any global staff account.
 * A stolen or guessed QR token is useless unless the scanner is also running
 * that specific event. Every log stores who recorded it (checked_in_by), so a
 * check-in can always be traced back. Undoing a check-in stays with the
 * organizer.
 */
class AttendancePolicy
{
    /** Recording attendance: the event's organizer, or staff approved for this event. */
    public function checkIn(User $user, Event $event): bool
    {
        return $event->isRunBy($user) || EventStaffService::isApprovedStaff($user, $event);
    }

    /** Undoing a check-in (an audited correction): the event's organizer only. */
    public function undoCheckIn(User $user, Event $event): bool
    {
        return $event->isRunBy($user);
    }

    /** Reading attendance (log, live count): the organizer, approved staff, or an admin. */
    public function viewAttendance(User $user, Event $event): bool
    {
        return $event->canBeManagedBy($user)
            || EventStaffService::isApprovedStaff($user, $event);
    }

    /** The attendance report and its export: the organizer, or an admin. */
    public function viewReport(User $user, Event $event): bool
    {
        return $event->canBeManagedBy($user);
    }
}
