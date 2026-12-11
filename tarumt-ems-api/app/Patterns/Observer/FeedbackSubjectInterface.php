<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Pattern: Observer Pattern (Subject Interface)
 * Description: Defines the contract for attaching, detaching, and notifying feedback observers.
 */

namespace App\Patterns\Observer;

interface FeedbackSubjectInterface
{
    /**
     * Attach an observer to receive state-change notifications.
     */
    public function attach(FeedbackObserverInterface $observer): void;

    /**
     * Detach a previously attached observer.
     */
    public function detach(FeedbackObserverInterface $observer): void;

    /**
     * Notify all attached observers with the event payload and collect their execution summaries.
     *
     * @param  array<string, mixed>  $payload
     * @return array<int, array<string, mixed>>
     */
    public function notify(array $payload): array;
}
