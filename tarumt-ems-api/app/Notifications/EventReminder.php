<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.9 Reminders & Event Analytics
 * Purpose:  E-mail reminder 24 hours and 1 hour before a session.
 */

namespace App\Notifications;

use App\Models\EventSchedule;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * "Your event starts soon" — sent 24 hours and again 1 hour before each
 * session to everyone holding a seat (SendEventReminders). In development
 * MAIL_MAILER=log, so it lands in storage/logs/laravel.log.
 */
class EventReminder extends Notification
{
    public function __construct(public EventSchedule $schedule, public int $registrationId, public int $hoursBefore)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $event = $this->schedule->event;
        $tz = 'Asia/Kuala_Lumpur';
        $starts = $this->schedule->start_datetime->copy()->timezone($tz)->format('D, j M Y, g:i a');
        $ends = $this->schedule->end_datetime->copy()->timezone($tz)->format('g:i a');
        // Module 3's venues table keys on venue_id / venue_name (same lookup
        // as the ticket and the calendar file).
        $venue = $event->venueBookings()->whereIn('status', ['approved', 'completed'])
            ->with('venue:venue_id,venue_name')->orderBy('start_datetime')->first()?->venue?->venue_name;
        $frontend = config('attendance.frontend_url');

        // "Today" / "Tomorrow" by the campus calendar, not by the 24-hour
        // window: a 3 pm session reminded about just after midnight is today.
        $startDay = $this->schedule->start_datetime->copy()->timezone($tz)->startOfDay();
        $when = match (true) {
            $this->hoursBefore === 1 => 'Starting within the hour',
            $startDay->equalTo(now($tz)->startOfDay()) => 'Today',
            default => 'Tomorrow',
        };

        return (new MailMessage)
            ->subject("{$when}: {$event->title}")
            ->greeting("Hi {$notifiable->full_name},")
            ->line("{$event->title} — {$this->schedule->session_title}")
            ->line("When: {$starts} – {$ends} (Malaysia time)")
            ->line('Where: '.($venue ?? 'see the event page'))
            ->line('Show your QR ticket at the door to check in.')
            ->action('Open my ticket', "{$frontend}/my/registrations/{$this->registrationId}");
    }
}
