<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.4 QR Code Ticket Generation
 * Purpose:  Builds the .ics calendar file for a ticket's sessions.
 */

namespace App\Services\Calendar;

use App\Models\EventRegistration;
use Illuminate\Support\Carbon;

/**
 * Builds a standards-compliant .ics (RFC 5545) calendar file for a
 * registration, so "I'm registered" turns into an actual entry on the
 * student's own calendar app instead of something they have to remember to
 * come back and check — real registration platforms (Eventbrite, Luma,
 * campus portals) all offer this; a system that makes you re-check the
 * website for "when was this again?" is missing a basic, expected piece of
 * the registration flow.
 *
 * One VEVENT per session: a multi-session workshop becomes multiple
 * calendar entries (so a student who only attends the morning block isn't
 * shown a single all-day block covering a session they're skipping).
 */
class IcsCalendarGenerator
{
    /** @return string|null null when the event has no scheduled session to export */
    public function generate(EventRegistration $registration): ?string
    {
        $event = $registration->event;
        $schedules = $event->schedules()->orderBy('start_datetime')->get();

        if ($schedules->isEmpty()) {
            return null;
        }

        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//TAR UMT EMS//Event Registration & Attendance//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
        ];

        // Where and how to get back to the ticket — what a calendar entry
        // is actually opened for on the day.
        $venue = $event->venueBookings()->where('status', 'approved')->with('venue:id,name,block_location')->first()?->venue;
        $location = $venue ? trim("{$venue->name}, {$venue->block_location}", ', ') : null;
        $ticketUrl = config('attendance.frontend_url')."/my/registrations/{$registration->id}";

        foreach ($schedules as $schedule) {
            $summary = $schedules->count() > 1
                ? "{$event->title}: {$schedule->session_title}"
                : $event->title;

            $lines[] = 'BEGIN:VEVENT';
            $lines[] = "UID:registration-{$registration->id}-schedule-{$schedule->id}@tarumt-ems";
            $lines[] = 'DTSTAMP:'.$this->formatUtc(Carbon::now());
            $lines[] = 'DTSTART:'.$this->formatUtc($schedule->start_datetime);
            $lines[] = 'DTEND:'.$this->formatUtc($schedule->end_datetime);
            $lines[] = 'SUMMARY:'.$this->escapeText($summary);
            $lines[] = 'DESCRIPTION:'.$this->escapeText("Your ticket: {$ticketUrl}

".($event->description ?? ''));
            if ($location) {
                $lines[] = 'LOCATION:'.$this->escapeText($location);
            }
            $lines[] = 'URL:'.$ticketUrl;
            $lines[] = 'STATUS:CONFIRMED';
            $lines[] = 'END:VEVENT';
        }

        $lines[] = 'END:VCALENDAR';

        // RFC 5545 requires CRLF line endings.
        return implode("\r\n", $lines)."\r\n";
    }

    private function formatUtc(Carbon|string $value): string
    {
        return Carbon::parse($value)->utc()->format('Ymd\THis\Z');
    }

    /** Escape commas, semicolons, newlines and backslashes per RFC 5545 §3.3.11. */
    private function escapeText(string $value): string
    {
        $value = str_replace(['\\', ',', ';'], ['\\\\', '\\,', '\\;'], $value);

        return str_replace(["\r\n", "\n"], '\\n', $value);
    }
}
