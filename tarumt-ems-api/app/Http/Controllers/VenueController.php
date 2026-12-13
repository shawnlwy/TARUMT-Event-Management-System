<?php

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\Http\Controllers;

use App\Enums\VenueStatus;

use App\Models\Venue;
use App\Models\VenueBooking;
use App\Models\VenueStatusChange;
use App\Services\VenueBooking\VenueAvailability;
use App\Services\VenueBooking\VenueBookingFacade;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class VenueController extends Controller
{
    private const VENUE_TYPES = ['Building', 'Hall', 'Classroom', 'Meeting Room', 'Laboratory', 'Court'];

    private const VENUE_FIELDS = [
        'venue_name' => ['required', 'string', 'max:150'],
        'venue_type' => ['required', 'string', 'max:255'],
        'max_capacity' => ['required', 'integer', 'min:0', 'max:4294967295'],
        'description' => ['nullable', 'string', 'max:16000'],
        'is_bookable' => ['required', 'boolean'],
    ];

    public function __construct(
        private readonly VenueBookingFacade $bookingFacade,
        private readonly VenueAvailability $venueAvailability,
    ) {
    }

    public function index(): JsonResponse
    {
        return response()->json(Venue::query()->orderByDesc('updated_at')->orderByDesc('venue_id')->get());
    }

    public function overview(): JsonResponse
    {
        $venues = Venue::query()
            ->select(['venue_id', 'venue_name', 'venue_type', 'parent_venue_id', 'status', 'is_bookable'])
            ->withCount('bookings')
            ->orderByDesc('bookings_count')
            ->orderBy('venue_id')
            ->get();

        return response()->json($venues);
    }

    public function availability(Request $request): JsonResponse
    {
        $format = 'Y-m-d\TH:i';
        $data = $request->validate([
            'starts_at' => ['required', 'date_format:'.$format],
            'ends_at' => ['nullable', 'date_format:'.$format, 'after:starts_at'],
        ], [], ['starts_at' => 'start time', 'ends_at' => 'end time']);
        $start = CarbonImmutable::createFromFormat('!'.$format, $data['starts_at'], 'Asia/Kuala_Lumpur');
        $end = isset($data['ends_at'])
            ? CarbonImmutable::createFromFormat('!'.$format, $data['ends_at'], 'Asia/Kuala_Lumpur')
            : $start->addMinutes(30);

        $venues = $this->venueAvailability->availableVenues($start, $end);
        if ($request->user()->role?->name === 'organizer') {
            return response()->json($venues->map(fn (Venue $venue) => $venue->only([
                'venue_id', 'venue_name', 'venue_type', 'floor', 'max_capacity',
            ])));
        }

        return response()->json($venues);
    }

    public function organizerDetails(int $venueId): JsonResponse
    {
        $fields = ['venue_id', 'parent_venue_id', 'venue_name', 'venue_type', 'floor', 'max_capacity', 'is_bookable', 'description'];
        $relatedFields = ['venue_id', 'parent_venue_id', 'venue_name', 'venue_type', 'floor', 'is_bookable'];
        $venue = Venue::query()->where('status', 'active')->findOrFail($venueId, $fields);

        return response()->json([
            'venue' => $venue->only($fields),
            'parent' => $venue->parent()->where('status', 'active')->first($relatedFields)?->only($relatedFields),
            'children' => $venue->children()->where('status', 'active')->orderBy('venue_name')->get($relatedFields)
                ->map(fn (Venue $child) => $child->only($relatedFields)),
        ]);
    }
    public function bookings(Request $request, int $venueId): JsonResponse
    {
        $data = $request->validate(['week' => ['required', 'date_format:Y-m-d']]);
        $start = CarbonImmutable::parse($data['week'], 'Asia/Kuala_Lumpur')->startOfWeek(CarbonImmutable::MONDAY);
        $venue = Venue::findOrFail($venueId);

        $bookings = $venue->bookings()
            ->with(['venue:venue_id,venue_name', 'event:id,title', 'requester:id,full_name', 'approver:id,full_name'])
            ->whereIn('status', ['approved', 'completed'])
            ->where('start_datetime', '<', $start->addWeek()->utc())
            ->where('end_datetime', '>', $start->utc())
            ->orderBy('start_datetime')
            ->orderBy('id')
            ->get()
            ->map($this->bookingData(...));

        return response()->json($bookings);
    }

    public function bookingIndex(): JsonResponse
    {
        $bookings = VenueBooking::query()
            ->with(['venue:venue_id,venue_name', 'event:id,title', 'requester:id,full_name', 'approver:id,full_name'])
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->get()
            ->map($this->bookingData(...));

        return response()->json($bookings);
    }

    public function storeBooking(Request $request): JsonResponse
    {
        $dateFormat = 'Y-m-d\TH:i';
        $data = $request->validate([
            'venue_id' => ['required', 'integer', 'exists:venues,venue_id'],
            'event_id' => ['nullable', 'integer', 'exists:events,id'],
            'starts_at' => ['required', 'date_format:'.$dateFormat],
            'ends_at' => ['required', 'date_format:'.$dateFormat, 'after:starts_at'],
            'remarks' => ['nullable', 'string', 'max:16000'],
        ], [], ['starts_at' => 'start time', 'ends_at' => 'end time']);
        $start = CarbonImmutable::createFromFormat('!'.$dateFormat, $data['starts_at'], 'Asia/Kuala_Lumpur');
        $end = CarbonImmutable::createFromFormat('!'.$dateFormat, $data['ends_at'], 'Asia/Kuala_Lumpur');
        $booking = $this->bookingFacade->create(
            $data['venue_id'],
            $start,
            $end,
            $request->user()->getAuthIdentifier(),
            $data['event_id'] ?? null,
            $data['remarks'] ?? null,
        );
        $booking->load(['venue:venue_id,venue_name', 'event:id,title', 'requester:id,full_name', 'approver:id,full_name']);
        return response()->json($this->bookingData($booking), 201);
    }

    private function bookingData(VenueBooking $booking): array
    {
        return [
            'id' => $booking->id,
            'venue' => $booking->venue,
            'event_id' => $booking->event_id,
            'event_title' => $booking->event?->title,
            'requester' => $booking->requester,
            'approver' => $booking->approver,
            'requested_at' => $booking->created_at?->toIso8601String(),
            'updated_at' => $booking->updated_at?->toIso8601String(),
            'remarks' => $booking->remarks,
            'starts_at' => $booking->start_datetime->toIso8601String(),
            'ends_at' => $booking->end_datetime->toIso8601String(),
            'status' => $booking->status,
            'can_complete_non_event' => $booking->event_id === null && $booking->status === 'approved'
                && $booking->end_datetime !== null && $booking->end_datetime->lte(now()),
        ];
    }
    public function store(Request $request): JsonResponse
    {
        $mainFields = array_replace(self::VENUE_FIELDS, [
            'venue_name' => [...self::VENUE_FIELDS['venue_name'], Rule::unique('venues')],
            'floor_plan_type' => ['nullable', Rule::in(['drawn', 'upload'])],
            'drawing' => ['sometimes', 'array'],
            'floor_image' => ['sometimes', 'string', 'max:2796240'],
            'venue_type' => ['required', Rule::in(self::VENUE_TYPES)],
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
        $attributes = [
            'venue_name' => 'main venue name',
            'venue_type' => 'main venue type',
            'max_capacity' => 'main venue max capacity',
            'description' => 'main venue description',
            'is_bookable' => 'main venue bookable setting',
            'floor_plan_type' => 'main venue floor plan type',
            'drawing' => 'main venue drawing',
            'floor_image' => 'main venue floor plan image',
            'children.*' => 'Child Venue :position',
        ];
        foreach (array_keys($childFields) as $field) {
            $label = $field === 'floor' ? 'floor' : substr($attributes[$field], strlen('main venue '));
            $attributes['children.*.'.$field] = 'Child Venue :position '.$label;
        }
        $data = $request->validate($rules, [
            'venue_name.unique' => 'This main venue name is already in use.',
            'children.*.venue_name.unique' => 'The name for Child Venue :position is already in use.',
            'children.*.venue_name.distinct' => 'Child Venue :position has the same name as another child venue.',
        ], $attributes);
        $children = $data['children'] ?? [];
        unset($data['children']);

        $venue = $this->saveWithUniqueName(function () use ($data, $children) {
            $data['parent_venue_id'] = null;
            $data['floor'] = null;
            $data['status'] = VenueStatus::Active->value;
            $data['has_children'] = $children !== [];
            $venue = $this->createVenueWithFloorPlan($data);

            foreach ($children as $index => $child) {
                $child['has_children'] = false;
                $child['status'] = VenueStatus::Active->value;
                $child['parent_venue_id'] = $venue->getKey();
                $this->createVenueWithFloorPlan($child, "children.{$index}.");
            }

            return $venue->load('children');
        });

        return response()->json($venue, 201);
    }

    private function createVenueWithFloorPlan(array $data, string $prefix = ''): Venue
    {
        $type = $data['floor_plan_type'] ?? null;
        $drawing = $data['drawing'] ?? null;
        $image = $data['floor_image'] ?? null;
        unset($data['drawing'], $data['floor_image']);

        $venue = Venue::create($data);

        if ($type === 'drawn' && $drawing !== null) {
            try {
                VenueFloorPlanController::saveDrawing($venue, VenueFloorPlanController::validateDrawing($drawing));
            } catch (ValidationException $error) {
                $messages = [];
                foreach ($error->errors() as $field => $issues) {
                    $messages[$prefix.'drawing.'.$field] = $issues;
                }
                throw ValidationException::withMessages($messages);
            }
        }

        if ($type === 'upload' && $image !== null) {
            $parts = explode(',', $image, 2);
            $bytes = isset($parts[1]) ? base64_decode($parts[1], true) : false;
            $info = $bytes && strlen($bytes) <= 2 * 1024 * 1024 ? @getimagesizefromstring($bytes) : false;

            if (!$info || !in_array($info[2], [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP], true)
                || $info[0] > 8192 || $info[1] > 8192) {
                throw ValidationException::withMessages([
                    $prefix.'floor_image' => 'Choose a PNG, JPEG or WebP image up to 2 MB and 8192 × 8192 pixels.',
                ]);
            }

            $venue->floor_plan_image = 'data:'.$info['mime'].';base64,'.base64_encode($bytes);
            $venue->save();
        }

        return $venue;
    }

    public function update(Request $request, int $venueId): JsonResponse
    {
        $data = $request->validate(array_replace(self::VENUE_FIELDS, [
            'venue_name' => [...self::VENUE_FIELDS['venue_name'], Rule::unique('venues')->ignore($venueId, 'venue_id')],
            'floor' => ['nullable', 'string', 'max:255'],
            'status' => ['required', Rule::enum(VenueStatus::class)],
        ]));

        $result = $this->saveWithUniqueName(function () use ($venueId, $data) {
            $venue = Venue::query()->lockForUpdate()->findOrFail($venueId);
            if ($data['venue_type'] !== $venue->venue_type && !in_array($data['venue_type'], self::VENUE_TYPES, true)) {
                throw ValidationException::withMessages(['venue_type' => 'Select a valid venue type.']);
            }
            if ($venue->parent_venue_id === null) {
                unset($data['floor']);
            }
            $affectedIds = [];
            $status = $data['status'];
            if ($status !== 'active') {
                $data['is_bookable'] = false;
                if ($status !== $venue->status) {
                    $affectedIds = $this->setUnavailable($venue, $status, 'set this venue to '.ucfirst($status));
                }
            }
            if ($status === 'active') {
                VenueStatusChange::record($venue, $status);
            }
            $venue->fill($data)->touch();

            return [
                'venue' => $venue->refresh(),
                'venue_ids' => $affectedIds,
                'venues' => Venue::query()->whereKey($affectedIds ?: [$venueId])->get(),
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
        $result = DB::transaction(function () use ($venueId) {
            $venue = Venue::query()->lockForUpdate()->findOrFail($venueId);

            if ($venue->status === 'inactive') {
                abort(409, 'Cannot delete this venue. It is already inactive.');
            }

            $affectedIds = $this->setUnavailable($venue, 'inactive', 'delete this venue');

            return [
                'venue_ids' => $affectedIds,
                'venues' => Venue::query()->whereKey($affectedIds)->get(),
            ];
        }, 3);

        return response()->json($result);
    }

    private function setUnavailable(Venue $venue, string $status, string $action): array
    {
        $affected = $this->venueAvailability->lockSubtree($venue);
        $booking = VenueBooking::query()
            ->whereIn('venue_id', $affected)
            ->where('status', 'approved')
            ->lockForUpdate()
            ->first(['venue_id']);

        if ($booking) {
            $location = $booking->venue_id == $venue->getKey() ? 'This venue' : 'One of its child venues';
            abort(409, "Cannot {$action}. {$location} has an approved booking.");
        }

        $remarks = $action === 'delete this venue' ? 'Venue deactivated through Delete Venue.' : null;
        foreach (Venue::query()->whereKey($affected->all())->where('status', '!=', $status)->get() as $item) {
            VenueStatusChange::record(
                $item,
                $status,
                $item->is($venue) ? $remarks : "Changed with parent venue {$venue->venue_name}.",
            );
        }

        Venue::query()->whereKey($affected->all())->update([
            'status' => $status,
            'is_bookable' => false,
            'updated_at' => now(),
        ]);

        return $affected->all();
    }
}
