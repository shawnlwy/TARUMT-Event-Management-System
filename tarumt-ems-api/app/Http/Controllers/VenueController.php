<?php

namespace App\Http\Controllers;

use App\Models\Venue;
use App\Models\VenueBooking;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class VenueController extends Controller
{
    private const VENUE_FIELDS = [
        'venue_name' => ['required', 'string', 'max:150'],
        'venue_type' => ['required', 'string', 'max:255'],
        'capacity' => ['required', 'integer', 'min:0', 'max:4294967295'],
        'description' => ['nullable', 'string', 'max:16000'],
        'is_bookable' => ['required', 'boolean'],
    ];

    public function index(): JsonResponse
    {
        return response()->json(Venue::query()->orderBy('venue_id')->get());
    }

    public function bookings(Request $request, int $venueId): JsonResponse
    {
        $data = $request->validate(['week' => ['required', 'date_format:Y-m-d']]);
        $start = CarbonImmutable::parse($data['week'], 'Asia/Kuala_Lumpur')->startOfWeek(CarbonImmutable::MONDAY);
        $venue = Venue::findOrFail($venueId);

        $bookings = $venue->bookings()
            ->with('event:id,title')
            ->where('start_datetime', '<', $start->addWeek()->utc())
            ->where('end_datetime', '>', $start->utc())
            ->orderBy('start_datetime')
            ->orderBy('id')
            ->get()
            ->map(fn (VenueBooking $booking) => [
                'id' => $booking->id,
                'event_title' => $booking->event->title,
                'starts_at' => $booking->start_datetime->toIso8601String(),
                'ends_at' => $booking->end_datetime->toIso8601String(),
                'status' => $booking->status,
            ]);

        return response()->json($bookings);
    }

    public function store(Request $request): JsonResponse
    {
        $mainFields = array_replace(self::VENUE_FIELDS, [
            'venue_name' => [...self::VENUE_FIELDS['venue_name'], Rule::unique('venues')],
            'venue_type' => ['required', Rule::in(['Building', 'Hall', 'Classroom', 'Court'])],
        ]);
        $childFields = $mainFields + [
            'floor' => ['required', 'string', 'max:255'],
        ];
        $rules = $mainFields + [
            'children' => ['sometimes', 'array', 'list', 'max:50'],
            'children.*' => ['required', 'array:'.implode(',', array_keys($childFields))],
        ];
        foreach ($childFields as $field => $validation) {
            $rules['children.*.'.$field] = $validation;
        }
        $rules['children.*.venue_name'][] = 'distinct:ignore_case';
        $data = $request->validate($rules);
        $children = $data['children'] ?? [];
        unset($data['children']);

        $venue = $this->saveWithUniqueName(function () use ($data, $children) {
            $data['parent_venue_id'] = null;
            $data['floor'] = null;
            $data['status'] = 'active';
            $data['has_children'] = $children !== [];
            $venue = Venue::create($data);

            foreach ($children as $child) {
                $child['has_children'] = false;
                $child['status'] = 'active';
                $venue->children()->create($child);
            }

            return $venue->load('children');
        });

        return response()->json($venue, 201);
    }

    public function update(Request $request, int $venueId): JsonResponse
    {
        $data = $request->validate(array_replace(self::VENUE_FIELDS, [
            'venue_name' => [...self::VENUE_FIELDS['venue_name'], Rule::unique('venues')->ignore($venueId, 'venue_id')],
            'floor' => ['nullable', 'string', 'max:255'],
            'status' => ['required', Rule::in(['active', 'inactive', 'maintenance'])],
        ]));

        $result = $this->saveWithUniqueName(function () use ($venueId, $data) {
            $venue = Venue::query()->lockForUpdate()->findOrFail($venueId);
            if ($venue->parent_venue_id === null) {
                unset($data['floor']);
            }
            $affectedIds = [];
            if ($data['status'] === 'inactive') {
                $affectedIds = $this->deactivate($venue, 'set this venue to Inactive');
                $data['is_bookable'] = false;
            }
            $venue->update($data);

            return [
                'venue' => $venue->refresh(),
                'venue_ids' => $affectedIds,
            ];
        });

        return response()->json($result);
    }

    private function saveWithUniqueName(callable $save): mixed
    {
        try {
            return DB::transaction($save, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages([
                'venue_name' => 'Each venue and child venue must have a unique name.',
            ]);
        }
    }

    public function destroy(int $venueId): JsonResponse
    {
        $affectedIds = DB::transaction(function () use ($venueId) {
            $venue = Venue::query()->lockForUpdate()->findOrFail($venueId);

            return $this->deactivate($venue, 'delete this venue');
        }, 3);

        return response()->json(['venue_ids' => $affectedIds]);
    }

    private function deactivate(Venue $venue, string $action): array
    {
        $affected = collect([$venue->getKey()]);
        $parents = $affected;

        while ($parents->isNotEmpty()) {
            $parents = Venue::query()
                ->whereIn('parent_venue_id', $parents)
                ->whereNotIn('venue_id', $affected)
                ->lockForUpdate()
                ->pluck('venue_id');
            $affected = $affected->merge($parents);
        }

        $booking = VenueBooking::query()
            ->whereIn('venue_id', $affected)
            ->whereIn('status', ['pending', 'approved'])
            ->where('end_datetime', '>', now())
            ->lockForUpdate()
            ->first(['venue_id']);

        if ($booking) {
            $location = $booking->venue_id == $venue->getKey() ? 'This venue' : 'One of its child venues';
            abort(409, "Cannot {$action}. {$location} has an active booking.");
        }

        Venue::query()->whereKey($affected->all())->update([
            'status' => 'inactive',
            'is_bookable' => false,
        ]);

        return $affected->all();
    }
}
