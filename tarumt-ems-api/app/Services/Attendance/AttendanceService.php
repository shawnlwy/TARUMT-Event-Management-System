<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 *           2.7 Attendance Tracking & Event Staff
 * Purpose:  Context of the Strategy pattern: runs every check-in rule and records/undoes attendance.
 */

namespace App\Services\Attendance;

use App\Exceptions\CheckInFailedException;
use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\User;
use App\Services\Attendance\CheckIn\CheckInStrategyInterface;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Orchestrates "check a participant in", delegating resolution of *who* is
 * being checked in to whichever CheckInStrategyInterface the caller selected
 * (Strategy pattern — see CheckInStrategyInterface for the full rationale).
 */
class AttendanceService
{
    /** Campus time, for messages the door staff read. */
    private const TZ = 'Asia/Kuala_Lumpur';


    /**
     * Real check-in desks only admit people around the session itself: not
     * a week early, not after it's over. A scanned ticket is held to that
     * window strictly. A *manual* check-in may still be recorded after the
     * session ends — the organiser correcting the record for someone whose
     * phone died at the door — but never before doors open. That
     * after-the-fact correction is the organiser's alone: event staff help
     * at the door while it is open, and can't add someone's attendance
     * hours or days later.
     */
    private function assertWithinCheckInWindow(EventSchedule $schedule, string $method, bool $byOrganizer): void
    {
        // Doors open early; how early is config/attendance.php (default 30).
        $opensBefore = (int) config('attendance.opens_before_minutes', 30);
        $opensAt = $schedule->start_datetime->copy()->subMinutes($opensBefore);

        if (now()->lt($opensAt)) {
            throw new CheckInFailedException(sprintf(
                'Check-in for %s opens at %s (%d minutes before it starts).',
                $schedule->session_title,
                $opensAt->copy()->timezone(self::TZ)->format('g:i A, j M'),
                $opensBefore,
            ));
        }

        if ($method === 'qr_scan' && now()->gt($schedule->end_datetime)) {
            throw new CheckInFailedException(sprintf(
                '%s ended at %s, so ticket check-in is closed. Use manual check-in on the participants page to correct the record.',
                $schedule->session_title,
                $schedule->end_datetime->copy()->timezone(self::TZ)->format('g:i A, j M'),
            ));
        }

        if ($method === 'manual' && ! $byOrganizer && now()->gt($schedule->end_datetime)) {
            throw new CheckInFailedException(sprintf(
                '%s ended at %s. Only the organiser can add attendance after a session ends.',
                $schedule->session_title,
                $schedule->end_datetime->copy()->timezone(self::TZ)->format('g:i A, j M'),
            ));
        }
    }

    /**
     * @param array<string, mixed> $payload strategy-specific input, e.g.
     *        ['qr_token' => '...'] or ['registration_id' => 5]
     * @param int|null $scheduleId null for single-session events
     *
     * @throws CheckInFailedException
     */
    public function checkIn(
        CheckInStrategyInterface $strategy,
        Event $event,
        array $payload,
        User $scannedBy,
        ?int $scheduleId = null,
    ): AttendanceLog {
        $registration = $strategy->resolveRegistration($payload);

        if ($registration->event_id !== $event->id) {
            throw new CheckInFailedException('This ticket is for a different event.');
        }

        // Event staff can also hold a ticket; nobody records their own
        // attendance — someone else has to see them at the door.
        if ($registration->user_id === $scannedBy->id) {
            throw new CheckInFailedException("You can't check yourself in. Ask the organiser or another staff member.");
        }

        // Only an event that is actually running (published) — or already
        // finished, for after-the-fact corrections — takes attendance. A
        // cancelled or not-yet-published event never does.
        if (! in_array($event->status, ['published', 'completed'], true)) {
            throw new CheckInFailedException($event->status === 'cancelled'
                ? 'This event has been cancelled, so no one can be checked in.'
                : 'This event is not open yet, so no one can be checked in.');
        }

        // Real event logic: a single-day talk has one implicit session (no
        // event_schedules rows at all, scheduleId stays null throughout). A
        // multi-session event (e.g. a 2-day workshop) has real rows in
        // event_schedules, and the organizer scanning at a particular door
        // must say *which* session they're checking people into — otherwise
        // "attended" would be meaningless for a report broken down by day.
        $hasSchedules = $event->schedules()->exists();

        if ($hasSchedules) {
            // With only one session there's nothing to choose: use it.
            if ($scheduleId === null && $event->schedules()->count() === 1) {
                $scheduleId = $event->schedules()->value('id');
            }
            if ($scheduleId === null) {
                throw new CheckInFailedException('This event has multiple sessions — choose a session before checking participants in.');
            }

            $schedule = $event->schedules()->whereKey($scheduleId)->first();
            if (! $schedule) {
                throw new CheckInFailedException('That session does not belong to this event.');
            }

            $this->assertWithinCheckInWindow($schedule, $strategy->method(), $event->isRunBy($scannedBy));
        } else {
            // Defensive normalisation: an event with no sessions defined is
            // single-session by definition, regardless of what the caller sent.
            $scheduleId = null;
        }

        return DB::transaction(function () use ($registration, $scheduleId, $scannedBy, $strategy) {
            // Lock the registration row so two simultaneous check-ins for the
            // same participant (e.g. a double-tapped scan) can't both pass
            // the "already checked in?" check below before either commits.
            $registration = EventRegistration::where('id', $registration->id)->lockForUpdate()->first();

            if ($registration->status !== 'registered') {
                // Plain words for the door, not internal status names.
                throw new CheckInFailedException(match ($registration->status) {
                    'waitlisted' => "This person is on the waiting list (#{$registration->waitlist_position}) and doesn't have a seat yet.",
                    'cancelled' => 'This ticket was cancelled and is no longer valid.',
                    default => 'This ticket is not valid for check-in.',
                });
            }

            // A ticket issued before the account was suspended doesn't
            // outlive the suspension — same rule as every other endpoint.
            $holder = $registration->user()->first(['id', 'status']);
            if ($holder && $holder->status !== 'active') {
                throw new CheckInFailedException("This person's account is {$holder->status}, so they can't be checked in. Refer them to an administrator.");
            }

            // The DB's unique (registration_id, schedule_id) constraint does
            // NOT catch this for single-session events, because both rows
            // would have schedule_id = NULL and most databases (MySQL,
            // SQLite, Postgres) treat NULL <> NULL for uniqueness purposes.
            // So duplicate detection has to be an explicit, null-safe check
            // here; the DB constraint is just a defence-in-depth backstop
            // for the multi-session case.
            $existing = AttendanceLog::where('registration_id', $registration->id)
                ->when(
                    $scheduleId === null,
                    fn ($q) => $q->whereNull('schedule_id'),
                    fn ($q) => $q->where('schedule_id', $scheduleId),
                )
                ->with('scanner:id,full_name')
                ->first();

            if ($existing) {
                // Say *when* and *by whom* — at a busy door that's what settles
                // "but I already scanned in!" in seconds.
                throw new CheckInFailedException(sprintf(
                    'Already checked in at %s%s.',
                    $existing->checked_in_at->timezone(self::TZ)->format('g:i A, j M'),
                    $existing->scanner ? ' by '.$existing->scanner->full_name : '',
                ));
            }

            try {
                return AttendanceLog::create([
                    'registration_id' => $registration->id,
                    'schedule_id' => $scheduleId,
                    'checked_in_by' => $scannedBy->id,
                    'check_in_method' => $strategy->method(),
                    'checked_in_at' => now(),
                ]);
            } catch (QueryException $e) {
                throw new CheckInFailedException('This participant has already been checked in.', previous: $e);
            }
        });
    }

    /**
     * Undo a check-in recorded by mistake (wrong person scanned, wrong
     * button pressed). The attendance row is removed so reports are right
     * again, and the undo is written to an append-only audit file
     * (storage/logs/attendance-audit.log): what was undone, who recorded it
     * originally, who undid it, when, and why — so a correction can always
     * be traced even though the row itself is gone.
     */
    public function undo(AttendanceLog $log, User $undoneBy, ?string $reason = null): void
    {
        $entry = DB::transaction(function () use ($log, $undoneBy, $reason) {
            $log = AttendanceLog::whereKey($log->id)->lockForUpdate()
                ->with(['registration.user:id,university_id,full_name', 'schedule:id,session_title', 'scanner:id,full_name'])
                ->firstOrFail();

            $entry = [
                'action' => 'check_in_undone',
                'attendance_log_id' => $log->id,
                'event_id' => $log->registration?->event_id,
                'registration_id' => $log->registration_id,
                'attendee' => $log->registration?->user?->university_id,
                'session' => $log->schedule?->session_title,
                'method' => $log->check_in_method,
                'checked_in_at' => $log->checked_in_at?->toIso8601String(),
                'checked_in_by' => $log->scanner?->full_name,
                'undone_by' => $undoneBy->full_name.' (#'.$undoneBy->id.')',
                'undone_at' => now()->toIso8601String(),
                'reason' => $reason,
            ];

            $log->delete();

            return $entry;
        });

        // Only after the delete has committed — the audit file must never
        // claim an undo that was rolled back.
        Log::build(['driver' => 'single', 'path' => config('attendance.audit_log')])
            ->info('check-in undone', $entry);
    }
}
