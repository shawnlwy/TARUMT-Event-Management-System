<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Centralizes RBAC, post-event completion enforcement, and role-based evaluation eligibility
 *              aligned with Module 1 & Module 4's role model (admin, organizer, member + event_staff):
 *              - Organizer / Admin: cannot submit feedback; can manage forms & review evaluations.
 *              - Member approved as Event Staff (event_staff.status = 'approved'): submits Organizer Evaluation ('organizer').
 *              - Member registered as Event Participant (event_registrations.status = 'registered', or walk-in): submits Event Feedback ('event').
 *              - Submissions are strictly locked until the event has ended (events.status = 'completed').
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
     * Check whether a member is approved Event Staff for a specific event (Module 4 event_staff table).
     */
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
     * Check whether a member is eligible to submit feedback/evaluation for an event,
     * and automatically determine whether they are submitting Event Feedback ('event')
     * or Staff Organizer Evaluation ('organizer').
     *
     * @return array{eligible: bool, attended: bool, is_event_staff: bool, evaluation_type: string|null, reason: string|null}
     */
    public function checkSubmissionEligibility(User $user, Event $event): array
    {
        $roleName = strtolower((string) ($user->role?->name ?? ''));

        // 1. Organizers cannot submit feedback or evaluations — review & management only
        if ($roleName === 'organizer') {
            return [
                'eligible' => false,
                'attended' => false,
                'is_event_staff' => false,
                'evaluation_type' => null,
                'reason' => 'Organizers cannot submit feedback or evaluations. You may only manage forms and review your event evaluations.',
            ];
        }

        if ($roleName === 'admin') {
            return [
                'eligible' => false,
                'attended' => false,
                'is_event_staff' => false,
                'evaluation_type' => null,
                'reason' => 'Administrators review and manage feedback rather than submitting evaluations.',
            ];
        }

        // Determine per-event staff vs participant role for members (and legacy staff/student roles)
        $approvedStaff = $this->isApprovedEventStaff($user, $event) || $roleName === 'staff';

        $registration = EventRegistration::query()
            ->where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->where('status', 'registered')
            ->first();

        $attended = $registration
            ? AttendanceLog::where('registration_id', $registration->id)->exists()
            : false;

        $inferredType = $approvedStaff ? 'organizer' : 'event';

        // 2. Post-event rule: feedback & evaluation only unlock AFTER the event has ended
        if ($event->status !== 'completed') {
            return [
                'eligible' => false,
                'attended' => $attended,
                'is_event_staff' => $approvedStaff,
                'evaluation_type' => $inferredType,
                'reason' => "Feedback and evaluation can only be submitted after the event has ended (current status: {$event->status}).",
            ];
        }

        // 3. Approved Event Staff -> evaluates the Event Organizer ('organizer')
        if ($approvedStaff) {
            if ($roleName === 'staff' && Schema::hasTable('event_staff') && !$this->isApprovedEventStaff($user, $event)) {
                return [
                    'eligible' => false,
                    'attended' => false,
                    'is_event_staff' => false,
                    'evaluation_type' => 'organizer',
                    'reason' => 'Only approved event staff who assisted with this event may submit an organizer evaluation.',
                ];
            }

            return [
                'eligible' => true,
                'attended' => true,
                'is_event_staff' => true,
                'evaluation_type' => 'organizer',
                'reason' => null,
            ];
        }

        // 4. Event Participant -> evaluates the Event ('event')
        if (isset($event->requires_registration) && !(bool) $event->requires_registration) {
            return [
                'eligible' => true,
                'attended' => $attended,
                'is_event_staff' => false,
                'evaluation_type' => 'event',
                'reason' => null,
            ];
        }

        if (!$registration) {
            return [
                'eligible' => false,
                'attended' => false,
                'is_event_staff' => false,
                'evaluation_type' => 'event',
                'reason' => 'Only registered event participants (for event feedback) or approved event staff (for organizer evaluation) may submit feedback for this event.',
            ];
        }

        return [
            'eligible' => true,
            'attended' => $attended,
            'is_event_staff' => false,
            'evaluation_type' => 'event',
            'reason' => null,
        ];
    }
}
