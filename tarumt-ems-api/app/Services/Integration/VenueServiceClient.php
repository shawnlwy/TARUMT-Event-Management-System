<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 *           2.5 Participant & Capacity Management
 * Purpose:  Consumes Module 3's venue service to cap an event's seats at the room's capacity.
 */

namespace App\Services\Integration;

use App\Models\Event;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Module 4's client for Module 3 (Venue Booking) — the consumption side of
 * the module-to-module web service.
 *
 * Asks Module 3 which venue is booked for an event and how many people it
 * holds, so an organiser can't set more seats than the room fits.
 *
 * Contract (Module 3 provides; see MODULE4.md → "Web services"):
 *   GET {VENUE_SERVICE_URL}/api/integration/v1/events/{event}/venue
 *   Headers: X-Service-Key and X-Request-ID (UUID)
 *   200 → {"event_id": 1, "venue": {"id": 3, "name": "…", "capacity": 120}}
 *   404 → no approved venue booking for this event
 *
 * Failure is never fatal: if Module 3 isn't configured, is down, slow or
 * answers with something unexpected, the result says so and Module 4 carries
 * on — one module being unavailable must not stop another from working.
 */
class VenueServiceClient
{
    public function forEvent(Event $event): VenueCheck
    {
        $base = rtrim((string) config('integration.venue_service.base_url'), '/');
        if ($base === '') {
            return VenueCheck::notConfigured();
        }

        try {
            $response = Http::acceptJson()
                ->withHeaders([
                    'X-Service-Key' => (string) config('integration.venue_service.key'),
                    'X-Request-ID' => (string) Str::uuid(),
                ])
                ->timeout((float) config('integration.venue_service.timeout', 3))
                ->get("{$base}/api/integration/v1/events/{$event->id}/venue");
        } catch (ConnectionException $e) {
            Log::warning('Venue service unreachable', ['event' => $event->id, 'error' => $e->getMessage()]);

            return VenueCheck::unavailable();
        }

        if ($response->status() === 404) {
            return VenueCheck::noVenue();
        }

        $capacity = $response->json('venue.capacity');
        if (! $response->successful() || ! is_int($capacity) || $capacity < 0) {
            Log::warning('Venue service gave an unusable answer', ['event' => $event->id, 'status' => $response->status()]);

            return VenueCheck::unavailable();
        }

        return VenueCheck::found($capacity, (string) $response->json('venue.name', 'the booked venue'));
    }
}
