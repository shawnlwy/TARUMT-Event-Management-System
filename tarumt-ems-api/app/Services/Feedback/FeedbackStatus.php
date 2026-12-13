<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Checks Module 5 form availability and the attendee's submission status.
 */

namespace App\Services\Feedback;

use App\Models\EventRegistration;
use App\Models\FeedbackSubmission;
use App\Services\Integration\FeedbackServiceClient;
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
    public function __construct(private FeedbackServiceClient $feedback)
    {
    }

    /**
     * Sets `feedback` on each registration: null when there's nothing to
     * show, otherwise {available, submitted, closes_at}.
     *
     * @param  Collection<int, EventRegistration>  $registrations  one person's, with
     *         event.schedules and attendanceLogs loaded
     */
    public function attach(Collection $registrations, int $userId): void
    {
        $forms = $registrations
            ->filter(fn (EventRegistration $r) => $r->event && $r->status === 'registered' && $r->attendanceLogs->isNotEmpty())
            ->pluck('event_id')->unique()
            ->mapWithKeys(fn (int $id) => [$id => $this->feedback->forEvent($id)])
            ->filter();
        $formIds = $forms->pluck('form_id')->unique()->values();

        $submittedForms = $formIds->isEmpty()
            ? collect()
            : FeedbackSubmission::where('user_id', $userId)->whereIn('form_id', $formIds)->pluck('form_id')->flip();

        foreach ($registrations as $registration) {
            $registration->feedback = $this->statusFor($registration, $forms->get($registration->event_id), $submittedForms);
        }
    }

    private function statusFor(EventRegistration $registration, ?array $form, Collection $submittedForms): ?array
    {
        $attended = $registration->status === 'registered' && $registration->attendanceLogs->isNotEmpty();

        if (! $form || ! $attended) {
            return null;
        }

        $ends = $registration->event->schedules->max('end_datetime');
        $ended = $ends !== null && Carbon::parse($ends)->isPast();

        return [
            'available' => $ended && $form['is_open'],
            'submitted' => $submittedForms->has($form['form_id']),
            'closes_at' => $form['closes_at'] ?? null,
        ];
    }
}
