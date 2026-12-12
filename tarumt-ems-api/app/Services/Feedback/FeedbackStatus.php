<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Reads Module 5 tables to decide whether to show "Give feedback" on a ticket.
 */

namespace App\Services\Feedback;

use App\Models\EventRegistration;
use App\Models\FeedbackSubmission;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Module 4's side of the hand-off to Module 5 (Feedback): on an attendee's
 * own registration, whether there is feedback for them to give.
 *
 * Module 5 owns feedback forms and submissions; this only reads whether a
 * form is open for the event and whether this person already answered it,
 * so the ticket can show "Give feedback" (or "Feedback sent") at the right
 * moment: after the event has ended, and only to someone who attended —
 * the same rule Module 5 checks through the attendance web service.
 */
class FeedbackStatus
{
    /**
     * Sets `feedback` on each registration: null when there's nothing to
     * show, otherwise {available, submitted, closes_at}.
     *
     * @param  Collection<int, EventRegistration>  $registrations  one person's, with
     *         event.schedules, event.feedbackForm and attendanceLogs loaded
     */
    public function attach(Collection $registrations, int $userId): void
    {
        $formIds = $registrations->map(fn (EventRegistration $r) => $r->event?->feedbackForm?->id)->filter()->values();

        $submittedForms = $formIds->isEmpty()
            ? collect()
            : FeedbackSubmission::where('user_id', $userId)->whereIn('form_id', $formIds)->pluck('form_id')->flip();

        foreach ($registrations as $registration) {
            $registration->feedback = $this->statusFor($registration, $submittedForms);
        }
    }

    private function statusFor(EventRegistration $registration, Collection $submittedForms): ?array
    {
        $form = $registration->event?->feedbackForm;
        $attended = $registration->status === 'registered' && $registration->attendanceLogs->isNotEmpty();

        if (! $form || ! $attended) {
            return null;
        }

        $ends = $registration->event->schedules->max('end_datetime');
        $ended = $ends !== null && Carbon::parse($ends)->isPast();
        $open = $form->is_open && ($form->closes_at === null || $form->closes_at->isFuture());

        return [
            'available' => $ended && $open,
            'submitted' => $submittedForms->has($form->id),
            'closes_at' => $form->closes_at,
        ];
    }
}
