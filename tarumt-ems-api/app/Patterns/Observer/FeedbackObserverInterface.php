<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Pattern: Observer Pattern (Observer Interface)
 * Description: Defines the contract for all concrete observers that react to feedback events.
 */

namespace App\Patterns\Observer;

interface FeedbackObserverInterface
{
    /**
     * Return a human-readable observer name for audit and telemetry responses.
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
