<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Pattern: Observer Pattern (Concrete Subject)
 * Description: Broadcasts feedback submission state changes to all registered observers.
 */

namespace App\Patterns\Observer;

use App\Models\FeedbackSubmission;

class FeedbackSubmissionSubject implements FeedbackSubjectInterface
{
    /**
     * @var array<string, FeedbackObserverInterface>
     */
    private array $observers = [];

    private ?FeedbackSubmission $latestSubmission = null;

    public function attach(FeedbackObserverInterface $observer): void
    {
        $this->observers[$observer->getName()] = $observer;
    }

    public function detach(FeedbackObserverInterface $observer): void
    {
        unset($this->observers[$observer->getName()]);
    }

    /**
     * Record the latest submission state and trigger observer notifications.
     *
     * @param  string  $action  e.g. 'submitted', 'updated', 'deleted'
     * @return array<int, array<string, mixed>>
     */
    public function recordSubmissionEvent(FeedbackSubmission $submission, string $action = 'submitted'): array
    {
        $this->latestSubmission = $submission;

        return $this->notify([
            'action' => $action,
            'submission' => $submission,
            'form' => $submission->form,
            'event' => $submission->form?->event,
            'user' => $submission->user,
            'triggered_at' => now()->toIso8601String(),
        ]);
    }

    public function getLatestSubmission(): ?FeedbackSubmission
    {
        return $this->latestSubmission;
    }

    public function notify(array $payload): array
    {
        $results = [];

        foreach ($this->observers as $observer) {
            $results[] = [
                'observer' => $observer->getName(),
                'result' => $observer->update($this, $payload),
            ];
        }

        return $results;
    }
}
