<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Pattern: Observer Pattern (Concrete Observer 4 - Email Alert Notification)
 * Description: Automatically sends an email alert via Laravel Mail when a low rating (<= 2) is submitted
 *              or updated. Routes Event Feedback alerts to the Event Organizer and Staff Organizer Evaluation
 *              alerts strictly to the System Admin to preserve evaluation confidentiality.
 */

namespace App\Patterns\Observer;

use App\Models\User;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class EmailAlertObserver implements FeedbackObserverInterface
{
    private int $lowRatingThreshold;

    public function __construct(int $lowRatingThreshold = 2)
    {
        $this->lowRatingThreshold = $lowRatingThreshold;
    }

    public function getName(): string
    {
        return 'EmailAlertObserver';
    }

    public function update(FeedbackSubjectInterface $subject, array $payload): array
    {
        $submission = $payload['submission'] ?? null;
        $event = $payload['event'] ?? null;
        $action = $payload['action'] ?? 'submitted';

        if (!$submission || !$event || $action === 'deleted') {
            return ['status' => 'skipped', 'reason' => 'No active submission to notify'];
        }

        if ((int) $submission->overall_rating > $this->lowRatingThreshold) {
            return [
                'status' => 'not_required',
                'email_sent' => false,
                'rating' => (int) $submission->overall_rating,
            ];
        }

        $evalType = $submission->evaluation_type ?? 'event';
        $isOrganizerEval = $evalType === 'organizer';

        // Route Staff Organizer Evaluation alerts strictly to Admin; Participant Event Feedback alerts to Organizer
        if ($isOrganizerEval) {
            $admin = User::whereHas('role', fn ($q) => $q->where('name', 'admin'))
                ->where('status', 'active')
                ->first();
            $recipientEmail = $admin?->email;
            $recipientRole = 'Admin';
        } else {
            $event->loadMissing('organizer');
            $recipientEmail = $event->organizer?->email;
            $recipientRole = 'Organizer';
        }

        if (!$recipientEmail) {
            return [
                'status' => 'no_recipient',
                'email_sent' => false,
            ];
        }

        $label = $isOrganizerEval ? 'Staff Organizer Evaluation' : 'Participant Event Feedback';
        $reviewer = $submission->is_anonymous
            ? ($isOrganizerEval ? 'Anonymous Staff' : 'Anonymous Participant')
            : ($payload['user']?->full_name ?? "User #{$submission->user_id}");

        $mailSubject = "[TAR UMT EMS] Low Rating Alert ({$submission->overall_rating}/5) - {$event->title}";
        $body = implode("\n", [
            "TAR UMT Event Management System — Automated Low-Rating Alert",
            "------------------------------------------------------------",
            "Alert Type : {$label} ({$action})",
            "Event      : {$event->title}",
            "Rating     : {$submission->overall_rating} / 5",
            "Reviewer   : {$reviewer}",
            "Comments   : " . ($submission->comments ?: '(No written comments)'),
            "",
            "Please review the evaluation details inside the TAR UMT EMS Feedback & Evaluation dashboard.",
        ]);

        try {
            Mail::raw($body, function ($message) use ($recipientEmail, $mailSubject) {
                $message->to($recipientEmail)->subject($mailSubject);
            });

            Log::info('EmailAlertObserver dispatched low-rating email alert', [
                'recipient' => $recipientEmail,
                'recipient_role' => $recipientRole,
                'submission_id' => $submission->id,
                'rating' => $submission->overall_rating,
            ]);

            return [
                'status' => 'email_sent',
                'email_sent' => true,
                'recipient_role' => $recipientRole,
                'recipient' => $recipientEmail,
            ];
        } catch (Throwable $e) {
            // Never fail the participant's feedback submission if SMTP is temporarily unreachable
            Log::warning('EmailAlertObserver could not reach SMTP; alert recorded in log', [
                'recipient' => $recipientEmail,
                'error' => $e->getMessage(),
            ]);

            return [
                'status' => 'logged_fallback',
                'email_sent' => false,
                'recipient_role' => $recipientRole,
                'recipient' => $recipientEmail,
            ];
        }
    }
}
