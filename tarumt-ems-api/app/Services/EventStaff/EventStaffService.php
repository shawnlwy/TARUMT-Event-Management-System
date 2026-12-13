<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  Event staff rules: apply, withdraw, approve/decline/remove, is-approved-staff check.
 */

namespace App\Services\EventStaff;

use App\Exceptions\RegistrationException;
use App\Models\Event;
use App\Models\EventStaff;
use App\Models\User;
use App\Notifications\StaffApplicationChanged;
use App\Services\Registration\RegistrationService;
use Illuminate\Support\Facades\DB;

/**
 * Event Staff (Module 4): a staff member applies to help run one event, the
 * event's organizer approves or rejects, and an approved helper can check
 * attendees in at that event — nothing more (no capacity changes, no
 * removing people, no undoing check-ins).
 *
 *   apply ─> pending ─┬─> approved ──(organizer)──> revoked
 *                     └─> rejected
 *   pending / approved ──(applicant)──> withdrawn ──(apply again)──> pending
 *
 * A rejection or revocation is final for that event, so an applicant can't
 * keep re-applying after the organizer has said no.
 */
class EventStaffService
{
    public function __construct(private RegistrationService $registrations)
    {
    }

    public function apply(Event $event, User $user, ?string $message): EventStaff
    {
        $application = DB::transaction(function () use ($event, $user, $message) {
            if (! $user->hasRole('member')) {
                throw new RegistrationException('Only member accounts can apply to help run an event.');
            }
            if ($event->isRunBy($user)) {
                throw new RegistrationException("You're already this event's organiser.");
            }
            if (! $this->registrations->isRunning($event)) {
                throw new RegistrationException('This event has ended, been cancelled or is not published, so it is not taking staff.');
            }

            $existing = EventStaff::where('event_id', $event->id)->where('user_id', $user->id)->lockForUpdate()->first();

            if ($existing && $existing->status !== 'withdrawn') {
                throw new RegistrationException(match ($existing->status) {
                    'pending' => 'Your application is already waiting for the organiser.',
                    'approved' => "You're already on this event's staff.",
                    default => 'The organiser has declined your help for this event.',
                });
            }

            $attributes = ['status' => 'pending', 'message' => $message, 'decided_by' => null, 'decided_at' => null];

            return $existing
                ? tap($existing)->update($attributes)
                : EventStaff::create($attributes + ['event_id' => $event->id, 'user_id' => $user->id]);
        });

        $this->notify($event->organizer, $application, 'applied');

        return $application->refresh();
    }

    public function withdraw(EventStaff $application): EventStaff
    {
        if (! in_array($application->status, ['pending', 'approved'], true)) {
            throw new RegistrationException('There is no active application to withdraw.');
        }

        $application->update(['status' => 'withdrawn']);

        return $application->refresh();
    }

    /** @param 'approve'|'reject'|'revoke' $decision */
    public function decide(EventStaff $application, User $organizer, string $decision): EventStaff
    {
        $application = DB::transaction(function () use ($application, $organizer, $decision) {
            $application = EventStaff::whereKey($application->id)->lockForUpdate()->firstOrFail();

            [$from, $to] = match ($decision) {
                'approve' => ['pending', 'approved'],
                'reject' => ['pending', 'rejected'],
                'revoke' => ['approved', 'revoked'],
            };

            if ($application->status !== $from) {
                throw new RegistrationException(match ($application->status) {
                    'withdrawn' => 'The applicant has withdrawn.',
                    'approved' => 'Already approved.',
                    'rejected' => 'Already rejected.',
                    'revoked' => 'Already removed from staff.',
                    default => 'This application is still waiting for a decision.',
                });
            }

            if ($decision === 'approve' && ! $this->registrations->isRunning($application->event)) {
                throw new RegistrationException('This event has ended or been cancelled, so no one can join its staff.');
            }

            $application->update(['status' => $to, 'decided_by' => $organizer->id, 'decided_at' => now()]);

            return $application;
        });

        $this->notify($application->user, $application, $application->status);

        return $application->refresh();
    }

    /** Is this user approved staff for this event? (Used by the policies.) */
    public static function isApprovedStaff(User $user, Event $event): bool
    {
        return EventStaff::where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->where('status', 'approved')
            ->exists();
    }

    private function notify(?User $user, EventStaff $application, string $kind): void
    {
        try {
            $user?->notify(new StaffApplicationChanged($application->id, $kind));
        } catch (\Throwable $e) {
            report($e); // a mail outage must not undo the decision
        }
    }
}
