<?php

namespace App\Http\Controllers\Api\Integration;

use App\Http\Controllers\Controller;
use App\Models\Event;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EventVenueController extends Controller
{
    public function show(Request $request, int $event): JsonResponse
    {
        $key = config('integration.venue_service.key');
        $provided = (string) $request->header('X-Service-Key', '');

        if (! is_string($key) || strlen($key) < 32 || ! hash_equals($key, $provided)) {
            return response()->json(['message' => 'A valid X-Service-Key header is required.'], 401);
        }

        $venue = Event::findOrFail($event)->venueBookings()
            ->where('status', 'approved')
            ->with('venue:venue_id,venue_name,max_capacity')
            ->orderBy('start_datetime')
            ->orderBy('id')
            ->first()?->venue;

        if (! $venue) {
            return response()->json(['message' => 'No approved venue booking for this event.'], 404);
        }

        return response()->json([
            'event_id' => $event,
            'venue' => [
                'id' => $venue->venue_id,
                'name' => $venue->venue_name,
                'capacity' => $venue->max_capacity,
            ],
        ])->header('Cache-Control', 'no-store');
    }
}
