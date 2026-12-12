<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  E-mail about an event staff application (received, approved, declined, removed).
 */

namespace App\Notifications;

use App\Models\EventStaff;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Event Staff emails: the organiser hears about a new application; the
 * applicant hears the decision. (MAIL_MAILER=log in development.)
 */
class StaffApplicationChanged extends Notification
{
    public function __construct(public int $applicationId, public string $kind)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $application = EventStaff::with('event:id,title', 'user:id,full_name')->find($this->applicationId);
        $title = $application?->event?->title ?? 'your event';
        $eventId = $application?->event_id;
        $frontend = config('attendance.frontend_url');

        $mail = (new MailMessage)->greeting("Hi {$notifiable->full_name},");

        return match ($this->kind) {
            'applied' => $mail->subject("New staff application: {$title}")
                ->line("{$application?->user?->full_name} has applied to help run {$title}.")
                ->line($application?->message ? "Their note: \"{$application->message}\"" : 'They did not add a note.')
                ->action('Review applications', "{$frontend}/events/{$eventId}/participants"),
            'approved' => $mail->subject("You're on the staff for {$title}")
                ->line("The organiser approved your application to help run {$title}.")
                ->line('On the day, open Staff events and use Check-in to scan attendees in.')
                ->action('Open staff events', "{$frontend}/staff/events"),
            'rejected' => $mail->subject("Staff application not accepted: {$title}")
                ->line("The organiser of {$title} didn't accept your application this time."),
            'revoked' => $mail->subject("Removed from staff: {$title}")
                ->line("The organiser of {$title} has removed you from the event's staff. You can no longer check attendees in."),
            default => $mail->subject("Staff application update: {$title}"),
        };
    }
}
