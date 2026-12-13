<?php

/**
 * Author: Liew Je Yi
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Pattern: Observer Pattern (Observer Interface)
 * Description: Shared interface that every feedback observer implements.
 */

namespace App\Patterns\Observer;

interface FeedbackObserverInterface
{
    /**
     * Return a clear name for this observer so we can log and display what ran.
     */
    public function getName(): string;

    /**
     * React to a notification broadcast by a FeedbackSubjectInterface instance.
     *
     * @param  FeedbackSubjectInterface  $subject
     * @param  array<string, mixed>      $payload
     * @return array<string, mixed>
     */
    public function update(FeedbackSubjectInterface $subject, array $payload): array;
}
