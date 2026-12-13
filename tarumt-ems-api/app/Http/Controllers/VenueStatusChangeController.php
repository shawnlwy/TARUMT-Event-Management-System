<?php

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\Http\Controllers;

use App\Models\Venue;
use App\Models\VenueBooking;
use App\Models\VenueStatusChange;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VenueStatusChangeController extends Controller
{
    public function venue(Request $request, Venue $venue): JsonResponse
    {
        return $this->history($request, 'venue_id', $venue->getKey());
    }

    public function booking(Request $request, VenueBooking $booking): JsonResponse
    {
        return $this->history($request, 'venue_booking_id', $booking->getKey());
    }

    private function history(Request $request, string $column, int $id): JsonResponse
    {
        $input = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);

        return response()->json(VenueStatusChange::query()
            ->where($column, $id)
            ->orderByDesc('id')
            ->paginate($input['per_page'] ?? 10));
    }
}
