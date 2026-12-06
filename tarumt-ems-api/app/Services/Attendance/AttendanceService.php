<?php

namespace App\Services\Attendance;

use App\Exceptions\CheckInFailedException;
use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use App\Services\Attendance\CheckIn\CheckInStrategyInterface;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * Orchestrates "check a participant in", delegating resolution of *who* is
 * being checked in to whichever CheckInStrategyInterface the caller selected
 * (Strategy pattern — see CheckInStrategyInterface for the full rationale).
 */
class AttendanceService
{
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
            throw new CheckInFailedException('This registration does not belong to this event.');
        }

        return DB::transaction(function () use ($registration, $scheduleId, $scannedBy, $strategy) {
            // Lock the registration row so two simultaneous check-ins for the
            // same participant (e.g. a double-tapped scan) can't both pass
            // the "already checked in?" check below before either commits.
            $registration = EventRegistration::where('id', $registration->id)->lockForUpdate()->first();

            if ($registration->status !== 'registered') {
                throw new CheckInFailedException("Registration is '{$registration->status}', not eligible for check-in.");
            }

            // The DB's unique (registration_id, schedule_id) constraint does
            // NOT catch this for single-session events, because both rows
            // would have schedule_id = NULL and most databases (MySQL,
            // SQLite, Postgres) treat NULL <> NULL for uniqueness purposes.
            // So duplicate detection has to be an explicit, null-safe check
            // here; the DB constraint is just a defence-in-depth backstop
            // for the multi-session case.
            $alreadyCheckedIn = AttendanceLog::where('registration_id', $registration->id)
                ->when(
                    $scheduleId === null,
                    fn ($q) => $q->whereNull('schedule_id'),
                    fn ($q) => $q->where('schedule_id', $scheduleId),
                )
                ->exists();

            if ($alreadyCheckedIn) {
                throw new CheckInFailedException('This participant has already been checked in.');
            }

            try {
                return AttendanceLog::create([
                    'registration_id' => $registration->id,
                    'schedule_id' => $scheduleId,
                    'checked_in_by' => $scannedBy->id,
                    'check_in_method' => $strategy->method(),
                ]);
            } catch (QueryException $e) {
                throw new CheckInFailedException('This participant has already been checked in.', previous: $e);
            }
        });
    }
}
