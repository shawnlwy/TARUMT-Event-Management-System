<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.2 Registration Management & Cancellation
 *           2.3 Waiting List Management
 * Purpose:  E-mail: confirmed, waitlisted, moved into a seat, cancelled, removed, event cancelled.
 */

namespace App\Notifications;

use App\Models\EventRegistration;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Email the attendee whenever their registration changes in a way they
 * need to know about — most importantly being moved off the waiting
 * list into a seat. (In development MAIL_MAILER=log, so these land in
 * storage/logs/laravel.log instead of a real inbox.)
 *
 * Only the registration id is stored, not the model, so the mail always
 * reflects the registration's state at send time.
 */
class RegistrationStatusChanged extends Notification
{
    public function __construct(public int $registrationId, public string $kind)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $registration = EventRegistration::with('event')->find($this->registrationId);
        $title = $registration?->event?->title ?? 'your event';
        $frontend = config('attendance.frontend_url');
        $url = "{$frontend}/my/registrations/{$this->registrationId}";

        $mail = (new MailMessage)->greeting("Hi {$notifiable->full_name},");

        return match ($this->kind) {
            'confirmed' => $mail->subject("You're registered: {$title}")
                ->line("Your seat for {$title} is confirmed.")
                ->line('Your QR ticket is ready — show it at the door to check in.')
                ->action('View my ticket', $url),
            'waitlisted' => $mail->subject("You're on the waiting list: {$title}")
                ->line("{$title} is full, so you've joined the waiting list at position #{$registration?->waitlist_position}.")
                ->line("If a seat frees up, the next person in line gets it automatically — we'll email you if that's you.")
                ->action('Track my place in line', $url),
            'promoted' => $mail->subject("You've got a seat: {$title}")
                ->line("A seat opened up at {$title} and you were next in line, so it's now yours.")
                ->line("If you can no longer attend, please cancel so the next person can have it.")
                ->action('View my ticket', $url),
            'cancelled' => $mail->subject("Registration cancelled: {$title}")
                ->line("Your registration for {$title} has been cancelled, as you asked.")
                ->line('If a seat is still available, you can register again from the event page.')
                ->action('See the event', "{$frontend}/events/{$registration?->event_id}"),
            // Module 2 cancelled the event itself (Module4ServiceProvider).
            'event_cancelled' => $mail->subject("Event cancelled: {$title}")
                ->line("{$title} has been cancelled by its organiser, so it won't go ahead.")
                ->lineIf((bool) $registration?->event?->cancellation_reason, 'Reason: '.$registration?->event?->cancellation_reason)
                ->line($registration?->status === 'waitlisted'
                    ? 'You were on the waiting list, so nothing else needs doing.'
                    : 'Your ticket will no longer work, and there is nothing you need to do.')
                ->action('See the event', "{$frontend}/events/{$registration?->event_id}"),
            'removed' => $mail->subject("Registration removed: {$title}")
                ->line("The organizer of {$title} has removed your registration.")
                ->line('If you think this is a mistake, please contact the organizer.'),
            default => $mail->subject("Registration update: {$title}")->action('View registration', $url),
        };
    }
}
