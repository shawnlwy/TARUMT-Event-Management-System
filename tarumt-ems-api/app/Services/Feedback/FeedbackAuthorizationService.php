<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Centralizes RBAC, event visibility, QR attendance verification, and post-event rules:
 *              - Member Participant (event_registrations.status = 'registered'):
 *                  Can submit Event Feedback ('event') ONLY after QR attendance is scanned (attendance_logs exists).
 *              - Member Staff (event_staff.status = 'approved'):
 *                  Can submit Organizer Evaluation ('organizer') ONLY after the event has ended.
 *              - Organizer / Admin:
 *                  Cannot submit feedback/evaluation; can manage forms and review evaluations.
 */

namespace App\Services\Feedback;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventSchedule;
use App\Models\User;
use App\Services\Integration\Module4AttendanceClient;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class FeedbackAuthorizationService
{
    private readonly Module4AttendanceClient $module4Client;

    public function __construct(?Module4AttendanceClient $module4Client = null)
    {
        $this->module4Client = $module4Client ?? new Module4AttendanceClient();
    }

    /**
     * Resolve participant registration & QR attendance status by consuming Module 4's
     * REST Web Service (GET /api/integration/v1/events/{event}/attendance/{user}) first,
     * with a safe fallback to local Eloquent queries when Module 4's service is unconfigured/offline.
     *
     * @return array{is_participant: bool, attended: bool, sessions_attended: int, source: string}
     */
    private function resolveParticipantAttendance(User $user, Event $event): array
    {
        $remote = $this->module4Client->checkUserAttendance((int) $event->id, (int) $user->id);
        if ($remote !== null) {
            return [
                'is_participant' => $remote['registration_status'] === 'registered',
                'attended' => $remote['attended'],
                'sessions_attended' => $remote['sessions_attended'],
                'source' => 'module4_rest_api',
            ];
        }

        $registration = EventRegistration::query()
            ->where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->where('status', 'registered')
            ->first();

        $sessionsAttended = $registration
            ? AttendanceLog::where('registration_id', $registration->id)->count()
            : 0;

        return [
            'is_participant' => $registration !== null,
            'attended' => $sessionsAttended > 0,
            'sessions_attended' => $sessionsAttended,
            'source' => 'local_fallback',
        ];
    }
    public function isAdmin(User $user): bool
    {
        return strtolower((string) ($user->role?->name ?? '')) === 'admin';
    }

    public function canManageEventFeedback(User $user, Event $event): bool
    {
        if ($this->isAdmin($user)) {
            return true;
        }

        $roleName = strtolower((string) ($user->role?->name ?? ''));

        // Same rule as the rest of the app: the edition's organizer, or the owner of its series.
        return $roleName === 'organizer' && $event->canBeManagedBy($user);
    }

    public function isApprovedEventStaff(User $user, Event $event): bool
    {
        if (!Schema::hasTable('event_staff')) {
            return false;
        }

        return DB::table('event_staff')
            ->where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->where('status', 'approved')
            ->exists();
    }

    /**
     * Check whether an event has ended (explicitly marked 'completed', or a published event
     * whose scheduled sessions have all finished).
     */
    public function hasEventEnded(Event $event): bool
    {
        if ($event->status === 'completed') {
            return true;
        }

        if ($event->status === 'published') {
            $latestEnd = EventSchedule::query()
                ->where('event_id', $event->id)
                ->max('end_datetime');

            if ($latestEnd !== null && now()->greaterThan($latestEnd)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Determine whether a user is allowed to see a given event in the Feedback & Evaluation module.
     */
    public function isInvolvedInEvent(User $user, Event $event): bool
    {
        if ($this->canManageEventFeedback($user, $event)) {
            return true;
        }

        if ($this->isApprovedEventStaff($user, $event)) {
            return true;
        }

        return $this->resolveParticipantAttendance($user, $event)['is_participant'];
    }

    /**
     * Check submission eligibility and determine evaluation type ('event' vs 'organizer').
     *
     * @return array{eligible: bool, attended: bool, is_event_staff: bool, is_participant: bool, event_ended: bool, evaluation_type: string|null, reason: string|null}
     */
    public function checkSubmissionEligibility(User $user, Event $event): array
    {
        $roleName = strtolower((string) ($user->role?->name ?? ''));
        $eventEnded = $this->hasEventEnded($event);

        // 1. Organizers & Admins cannot submit feedback or evaluations
        if ($roleName === 'organizer') {
            return [
                'eligible' => false,
                'attended' => false,
                'is_event_staff' => false,
                'is_participant' => false,
                'event_ended' => $eventEnded,
                'evaluation_type' => null,
                'reason' => 'Organizers cannot submit feedback or evaluations. You may only manage forms and review your event evaluations.',
            ];
        }

        if ($roleName === 'admin') {
            return [
                'eligible' => false,
                'attended' => false,
                'is_event_staff' => false,
                'is_participant' => false,
                'event_ended' => $eventEnded,
                'evaluation_type' => null,
                'reason' => 'Administrators review and manage feedback rather than submitting evaluations.',
            ];
        }

        // Check per-event involvement: Approved Event Staff vs Registered Participant (via Module 4 REST API)
        $approvedStaff = $this->isApprovedEventStaff($user, $event);
        $attendanceInfo = $this->resolveParticipantAttendance($user, $event);
        $isParticipant = $attendanceInfo['is_participant'];
        $attended = $attendanceInfo['attended'];
        $attendanceSource = $attendanceInfo['source'];
        $sessionsAttended = $attendanceInfo['sessions_attended'];

        // 2. Member Staff -> Evaluates the Organizer ONLY after the event has ended
        if ($approvedStaff) {
            if (!$eventEnded) {
                return [
                    'eligible' => false,
                    'attended' => true,
                    'is_event_staff' => true,
                    'is_participant' => $isParticipant,
                    'event_ended' => false,
                    'evaluation_type' => 'organizer',
                    'reason' => "Organizer evaluation can only be submitted by event staff after the event has ended (current status: {$event->status}).",
                ];
            }

            return [
                'eligible' => true,
                'attended' => true,
                'is_event_staff' => true,
                'is_participant' => $isParticipant,
                'event_ended' => true,
                'evaluation_type' => 'organizer',
                'reason' => null,
            ];
        }

        // 3. Member Participant -> Gives Event Feedback ONLY after QR attendance is scanned
        if ($isParticipant) {
            if (!$attended) {
                return [
                    'eligible' => false,
                    'attended' => false,
                    'sessions_attended' => 0,
                    'attendance_source' => $attendanceSource,
                    'is_event_staff' => false,
                    'is_participant' => true,
                    'event_ended' => $eventEnded,
                    'evaluation_type' => 'event',
                    'reason' => 'You can only submit event feedback after your attendance QR code has been scanned at the event.',
                ];
            }

            return [
                'eligible' => true,
                'attended' => true,
                'sessions_attended' => $sessionsAttended,
                'attendance_source' => $attendanceSource,
                'is_event_staff' => false,
                'is_participant' => true,
                'event_ended' => $eventEnded,
                'evaluation_type' => 'event',
                'reason' => null,
            ];
        }

        // 4. Not involved in this event as either participant or approved event staff
        return [
            'eligible' => false,
            'attended' => false,
            'sessions_attended' => 0,
            'attendance_source' => $attendanceSource,
            'is_event_staff' => false,
            'is_participant' => false,
            'event_ended' => $eventEnded,
            'evaluation_type' => null,
            'reason' => 'You are not registered as a participant or approved as event staff for this event.',
        ];
    }
}
