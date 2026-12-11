<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Centralizes RBAC, post-event completion enforcement, and role-based evaluation eligibility.
 *              - Student (Participant): evaluates the Event ('event') after event is completed.
 *              - Staff: evaluates the Organizer ('organizer') after event is completed.
 *              - Organizer / Admin: cannot submit feedback; can manage and review evaluations.
 */

namespace App\Services\Feedback;

use App\Models\AttendanceLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class FeedbackAuthorizationService
{
    /**
     * Check whether the user is an administrator.
     */
    public function isAdmin(User $user): bool
    {
        return strtolower((string) ($user->role?->name ?? '')) === 'admin';
    }

    /**
     * Determine which evaluation type the authenticated user is allowed to submit.
     * - student -> 'event' (Participant feedback & evaluation for the event)
     * - staff   -> 'organizer' (Staff feedback & evaluation for the event organizer)
     * - organizer / admin -> null (not permitted to submit feedback)
     */
    public function resolveEvaluationType(User $user): ?string
    {
        $roleName = strtolower((string) ($user->role?->name ?? ''));

        return match ($roleName) {
            'student' => 'event',
            'staff' => 'organizer',
            default => null,
        };
    }

    /**
     * Check whether the user is allowed to manage feedback forms, questions,
     * and review full evaluation analytics for the given event.
     */
    public function canManageEventFeedback(User $user, Event $event): bool
    {
        if ($this->isAdmin($user)) {
            return true;
        }

        $roleName = strtolower((string) ($user->role?->name ?? ''));
        return $roleName === 'organizer' && (int) $event->organizer_id === (int) $user->id;
    }

    /**
     * Check whether a member is eligible to submit feedback/evaluation for an event.
     *
     * Rules enforced:
     * 1. Organizers (and Admins) cannot submit feedback or evaluations.
     * 2. Feedback/evaluation is only open AFTER the event has ended (status === 'completed').
     * 3. Staff submit Organizer Evaluations ('organizer').
     * 4. Students/Participants submit Event Feedback ('event') — requires active registration unless walk-in.
     *
     * @return array{eligible: bool, attended: bool, evaluation_type: string|null, reason: string|null}
     */
    public function checkSubmissionEligibility(User $user, Event $event): array
    {
        $roleName = strtolower((string) ($user->role?->name ?? ''));
        $evaluationType = $this->resolveEvaluationType($user);

        if ($roleName === 'organizer') {
            return [
                'eligible' => false,
                'attended' => false,
                'evaluation_type' => null,
                'reason' => 'Organizers cannot submit feedback or evaluations. You may only manage forms and review your event evaluations.',
            ];
        }

        if ($roleName === 'admin' || $evaluationType === null) {
            return [
                'eligible' => false,
                'attended' => false,
                'evaluation_type' => null,
                'reason' => 'Only event participants (students) and staff can submit feedback or evaluations.',
            ];
        }

        if ($event->status !== 'completed') {
            return [
                'eligible' => false,
                'attended' => false,
                'evaluation_type' => $evaluationType,
                'reason' => "Feedback and evaluation can only be submitted after the event has ended (current status: {$event->status}).",
            ];
        }

        // Staff evaluate the organizer after the event ends — verified against Module 4's event_staff table
        if ($evaluationType === 'organizer') {
            $isApprovedStaff = Schema::hasTable('event_staff')
                ? DB::table('event_staff')
                    ->where('event_id', $event->id)
                    ->where('user_id', $user->id)
                    ->where('status', 'approved')
                    ->exists()
                : true;

            if (!$isApprovedStaff) {
                return [
                    'eligible' => false,
                    'attended' => false,
                    'evaluation_type' => 'organizer',
                    'reason' => 'Only approved event staff who assisted with this event may submit an organizer evaluation.',
                ];
            }

            return [
                'eligible' => true,
                'attended' => true,
                'evaluation_type' => 'organizer',
                'reason' => null,
            ];
        }

        // Participant ('event') evaluation: allow walk-in events where requires_registration = false
        if (isset($event->requires_registration) && !(bool) $event->requires_registration) {
            return [
                'eligible' => true,
                'attended' => false,
                'evaluation_type' => 'event',
                'reason' => null,
            ];
        }

        $registration = EventRegistration::query()
            ->where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->where('status', 'registered')
            ->first();

        if (!$registration) {
            return [
                'eligible' => false,
                'attended' => false,
                'evaluation_type' => 'event',
                'reason' => 'Only participants registered for this event may submit event feedback.',
            ];
        }

        $attended = AttendanceLog::query()
            ->where('registration_id', $registration->id)
            ->exists();

        return [
            'eligible' => true,
            'attended' => $attended,
            'evaluation_type' => 'event',
            'reason' => null,
        ];
    }
}
