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

        $safeLabel = e("{$label} ({$action})");
        $safeEvent = e($event->title);
        $safeRating = e("{$submission->overall_rating} / 5");
        $safeReviewer = e($reviewer);
        $safeComments = nl2br(e($submission->comments ?: '(No written comments)'));

        $htmlBody = '<div style="font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #222;">'
            . '<div><strong>TAR UMT Event Management System &mdash; Automated Low-Rating Alert</strong></div>'
            . '<div style="margin-bottom: 10px;"><strong>-----------------------------------------------------------------------------</strong></div>'
            . '<table cellpadding="2" cellspacing="0" border="0" style="font-family: Arial, sans-serif; font-size: 14px; color: #222; border-collapse: collapse;">'
            . '<tr><td style="padding: 2px 10px 2px 0; vertical-align: top; white-space: nowrap;"><strong>Alert Type</strong></td><td style="padding: 2px 8px 2px 0; vertical-align: top;"><strong>:</strong></td><td style="padding: 2px 0; vertical-align: top;">' . $safeLabel . '</td></tr>'
            . '<tr><td style="padding: 2px 10px 2px 0; vertical-align: top; white-space: nowrap;"><strong>Event</strong></td><td style="padding: 2px 8px 2px 0; vertical-align: top;"><strong>:</strong></td><td style="padding: 2px 0; vertical-align: top;">' . $safeEvent . '</td></tr>'
            . '<tr><td style="padding: 2px 10px 2px 0; vertical-align: top; white-space: nowrap;"><strong>Rating</strong></td><td style="padding: 2px 8px 2px 0; vertical-align: top;"><strong>:</strong></td><td style="padding: 2px 0; vertical-align: top;">' . $safeRating . '</td></tr>'
            . '<tr><td style="padding: 2px 10px 2px 0; vertical-align: top; white-space: nowrap;"><strong>Reviewer</strong></td><td style="padding: 2px 8px 2px 0; vertical-align: top;"><strong>:</strong></td><td style="padding: 2px 0; vertical-align: top;">' . $safeReviewer . '</td></tr>'
            . '<tr><td style="padding: 2px 10px 2px 0; vertical-align: top; white-space: nowrap;"><strong>Comments</strong></td><td style="padding: 2px 8px 2px 0; vertical-align: top;"><strong>:</strong></td><td style="padding: 2px 0; vertical-align: top;">' . $safeComments . '</td></tr>'
            . '</table>'
            . '<p style="margin-top: 14px;">Please review the evaluation details inside the TAR UMT EMS Feedback &amp; Evaluation dashboard.</p>'
            . '</div>';

        try {
            Mail::html($htmlBody, function ($message) use ($recipientEmail, $mailSubject) {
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
