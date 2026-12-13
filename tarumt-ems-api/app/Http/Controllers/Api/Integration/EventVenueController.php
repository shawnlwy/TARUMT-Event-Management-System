<?php

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\Http\Controllers\Api\Integration;

use App\Http\Controllers\Controller;
use App\Models\Event;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class EventVenueController extends Controller
{
    public function show(Request $request, int $event): JsonResponse
    {
        $requestId = (string) $request->header('X-Request-ID', '');
        $validRequestId = Str::isUuid($requestId);
        $requestId = $validRequestId ? $requestId : (string) Str::uuid();
        $key = config('integration.venue_service.key');
        $provided = (string) $request->header('X-Service-Key', '');

        if (! is_string($key) || strlen($key) < 32 || ! hash_equals($key, $provided)) {
            return $this->reply($requestId, 401, ['message' => 'A valid X-Service-Key header is required.']);
        }

        if (! $validRequestId) {
            return $this->reply($requestId, 422, ['message' => 'X-Request-ID must contain a valid UUID.']);
        }

        $venue = Event::find($event)?->venueBookings()
            ->where('status', 'approved')
            ->with('venue:venue_id,venue_name,max_capacity')
            ->orderBy('start_datetime')
            ->orderBy('id')
            ->first()?->venue;

        if (! $venue) {
            return $this->reply($requestId, 404, ['message' => 'No approved venue booking for this event.']);
        }

        return $this->reply($requestId, 200, [
            'event_id' => $event,
            'venue' => [
                'id' => $venue->venue_id,
                'name' => $venue->venue_name,
                'capacity' => $venue->max_capacity,
            ],
        ]);
    }

    private function reply(string $requestId, int $code, array $data): JsonResponse
    {
        return response()->json([
            'status' => $code === 200 ? 'S' : 'F',
            'timeStamp' => now('UTC')->format('Y-m-d H:i:s'),
            'requestID' => $requestId,
            ...$data,
        ], $code, [
            'Cache-Control' => 'no-store',
            'X-Request-ID' => $requestId,
        ]);
    }
}
