<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreEventRequest;
use App\Http\Requests\UpdateEventRequest;
use App\Models\Event;
use App\Models\EventCategory;
use App\Models\EventSchedule;
use App\Services\EventManagementService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class EventController extends Controller
{
    public function __construct(protected EventManagementService $eventService) {}

    /**
     * Public: List categories for dropdown filters.
     * GET /api/categories
     */
    public function categories()
    {
        return response()->json(['data' => EventCategory::orderBy('name')->get()]);
    }

    /**
     * 1. PUBLIC / NORMAL USERS: Published events only (with search, filters & pagination).
     * GET /api/events?search=...&category_id=...&requires_registration=...&date_from=...&date_to=...&per_page=10
     */
    public function index(Request $request)
    {
        $status = in_array($request->status, ['published', 'completed']) ? $request->status : 'published';

        $query = Event::with(['category', 'organizer:id,full_name,faculty', 'schedules', 'series:id,name,status,owner_id', 'bannerImages'])
            ->where('status', $status);

        $this->applyFilters($query, $request);

        return response()->json(
            $query->latest('published_at')->paginate($request->integer('per_page', 10))
        );
    }

    /**
     * 2. ORGANIZER ("My Events"): All events owned by the logged-in organizer (any status).
     * GET /api/my-events?status=draft&search=...
     */
    public function myEvents(Request $request)
    {
        $userId = $request->user()->id;

        $query = Event::with([
            'category',
            'series:id,name,status,owner_id',
            'schedules' => fn ($q) => $q->orderBy('start_datetime'),
            'bannerImages',
            'galleryImages',
            'resourceAllocations.resource',
            'venueBookings.venue:venue_id,venue_name,max_capacity,floor',
            'staff',
            'approvals.admin:id,full_name',
        ])
            ->withCount([
                'registrations as registered_count' => fn ($q) => $q->where('status', 'registered'),
                'registrations as waitlisted_count' => fn ($q) => $q->where('status', 'waitlisted'),
                'registrations as cancelled_count' => fn ($q) => $q->where('status', 'cancelled'),
                'registrations as checked_in_count' => fn ($q) => $q->where('status', 'registered')->whereHas('attendanceLogs'),
                'staff as pending_staff_count' => fn ($q) => $q->where('status', 'pending'),
            ])
            ->where(function ($q) use ($userId) {
                $q->where('organizer_id', $userId)
                ->orWhereHas('series', fn ($sq) => $sq->where('owner_id', $userId));
            });

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        $phase = $request->query('phase');
        $now = now();

        match ($phase) {
            'upcoming' => $query->where('status', '!=', 'cancelled')
                ->whereDoesntHave('schedules', fn ($q) => $q->where('start_datetime', '<=', $now)),
            'live' => $query->where('status', '!=', 'cancelled')
                ->whereHas('schedules', fn ($q) => $q->where('start_datetime', '<=', $now))
                ->whereHas('schedules', fn ($q) => $q->where('end_datetime', '>=', $now)),
            'past' => $query->where(fn ($q) => $q->where('status', 'cancelled')
                ->orWhere(fn ($q) => $q->has('schedules')
                    ->whereDoesntHave('schedules', fn ($q) => $q->where('end_datetime', '>=', $now)))),
            default => null,
        };

        $this->applyFilters($query, $request);

        return response()->json(
            $query->latest()->paginate($request->integer('per_page', 10))
        );
    }

    /**
     * 3. ORGANIZER ("Upcoming Campus / Competitor Events"):
     * Shows upcoming 'approved' and 'published' events from OTHER organizers for clash avoidance & planning.
     * GET /api/organizer/upcoming-events?search=...&category_id=...
     */
    public function upcomingCampusEvents(Request $request)
    {
        $query = Event::with(['category', 'organizer:id,full_name,faculty', 'schedules'])
            ->whereIn('status', ['approved', 'published'])
            ->where('organizer_id', '!=', $request->user()->id)
            ->whereHas('schedules', function ($q) {
                $q->where('end_datetime', '>=', now());
            });

        $this->applyFilters($query, $request);

        return response()->json(
            $query->latest()->paginate($request->integer('per_page', 10))
        );
    }

    /**
     * 4. ORGANIZER & ADMIN ("Date-Range Schedule Explorer"):
     * Returns a map of every date in the range that has at least one approved/published event (skips empty dates).
     * GET /api/events/calendar?start_date=2026-12-01&end_date=2026-12-31
     */
    public function eventsByDateRange(Request $request)
    {
        $validated = $request->validate([
            'start_date' => 'required|date',
            'end_date'   => 'required|date|after_or_equal:start_date',
        ]);

        $start = Carbon::parse($validated['start_date'], 'Asia/Kuala_Lumpur')->startOfDay();
        $end   = Carbon::parse($validated['end_date'], 'Asia/Kuala_Lumpur')->endOfDay();

        // Fetch all schedules within range belonging to approved or published events
        $schedules = EventSchedule::with(['event.category', 'event.organizer:id,full_name,faculty'])
            ->whereBetween('start_datetime', [$start->copy()->utc(), $end->copy()->utc()])
            ->whereHas('event', function ($q) {
                $q->whereIn('status', ['approved', 'published']);
            })
            ->orderBy('start_datetime')
            ->get();

        // Group by date (YYYY-MM-DD); dates with 0 events are naturally excluded (never null/empty)
        $groupedByDate = [];

        foreach ($schedules as $schedule) {
            $dateKey = Carbon::parse($schedule->start_datetime)->setTimezone('Asia/Kuala_Lumpur')->toDateString();

            // Avoid duplicating the same event on the same date if it has 2 sessions that day
            $eventId = $schedule->event->id;
            if (!isset($groupedByDate[$dateKey][$eventId])) {
                $groupedByDate[$dateKey][$eventId] = [
                    'event'    => $schedule->event,
                    'sessions' => [],
                ];
            }

            $groupedByDate[$dateKey][$eventId]['sessions'][] = [
                'id'             => $schedule->id,
                'session_title'  => $schedule->session_title,
                'start_datetime' => $schedule->start_datetime,
                'end_datetime'   => $schedule->end_datetime,
                'notes'          => $schedule->notes,
            ];
        }

        // Convert inner associative event maps to clean indexed arrays
        $result = collect($groupedByDate)->map(fn ($events) => array_values($events));

        return response()->json([
            'range' => [
                'start_date' => $start->toDateString(),
                'end_date'   => $end->toDateString(),
            ],
            'dates' => $result, // Only non-empty dates are returned
        ]);
    }

    /**
     * 5. ADMIN ("Master Event Directory"):
     * View EVERY event across ALL statuses (draft, pending_approval, revision_requested, approved, published, cancelled)
     * with full organizer, schedule, and approval history details.
     * GET /api/admin/events?status=...&organizer_id=...&search=...
     */
    public function adminIndex(Request $request)
    {
        $query = $request->boolean('summary')
            ? Event::with(['category:id,name', 'organizer:id,full_name', 'resourceAllocations.resource'])
                ->withCount([
                    'registrations as registered_count' => fn ($q) => $q->where('status', 'registered'),
                    'registrations as waitlisted_count' => fn ($q) => $q->where('status', 'waitlisted'),
                    'registrations as checked_in_count' => fn ($q) => $q->where('status', 'registered')->whereHas('attendanceLogs'),
                ])
            : Event::with([
                'category',
                'organizer:id,full_name,university_id,email,faculty',
                'schedules',
                'bannerImages',
                'galleryImages',
                'resourceAllocations.resource',
                'venueBookings.venue:venue_id,venue_name,max_capacity,floor',
                'staff',
                'approvals.admin:id,full_name',
                'series:id,name,status,owner_id'
            ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('organizer_id')) {
            $query->where('organizer_id', $request->organizer_id);
        }

        $this->applyFilters($query, $request);

        return response()->json(
            $query->latest()->orderByDesc('id')->paginate($request->integer('per_page', 15))
        );
    }

    /**
     * Public: View full event details (plus gallery when completed, and previous series galleries).
     * GET /api/events/{id}
     */
    public function show(Request $request, int $id)
    {
        $requestId = $request->header('X-Request-ID');
        $reply = function (array $data, int $code = 200) use ($requestId) {
            if ($requestId === null) {
                return response()->json($data, $code);
            }

            $id = Str::isUuid($requestId) ? $requestId : (string) Str::uuid();

            return response()->json([
                'status' => $code === 200 ? 'S' : 'F',
                'timeStamp' => now('UTC')->format('Y-m-d H:i:s'),
                'requestID' => $id,
                ...$data,
            ], $code, ['X-Request-ID' => $id, 'Cache-Control' => 'no-store']);
        };

        if ($requestId !== null && ! Str::isUuid($requestId)) {
            return $reply(['message' => 'X-Request-ID must contain a valid UUID.'], 422);
        }

        $event = Event::with([
            'category',
            'organizer:id,full_name,university_id,faculty',
            'schedules',
            'bannerImages',
            'resourceAllocations.resource',
            'venueBookings.venue:venue_id,venue_name,max_capacity,floor',
            'staff',
            'approvals.admin:id,full_name',
            'series:id,name,status,owner_id'
        ])->find($id);

        if (! $event) {
            return $reply(['message' => 'Event not found.'], 404);
        }

        $authUser = $request->user('sanctum');

        if (! $authUser || ! $event->canBeManagedBy($authUser)) {
            return $reply(['message' => 'You do not manage this event.'], 403);
        }
        $canViewGallery = $event->status === 'completed' || ($authUser && $event->canBeManagedBy($authUser));

        if ($canViewGallery) {
            $event->load('galleryImages');
        } else {
            $event->setRelation('galleryImages', collect());
        }

        $previousSeriesGalleries = collect();
        if ($event->series_id) {
            $previousSeriesGalleries = Event::with('galleryImages')
                ->where('series_id', $event->series_id)
                ->where('id', '!=', $event->id)
                ->where('status', 'completed')
                ->whereHas('galleryImages')
                ->latest('published_at')
                ->get(['id', 'title', 'edition_label', 'published_at']);
        }

        $event->setAttribute('previous_series_galleries', $previousSeriesGalleries);

        return $reply(['event' => $event]);
    }

    /**
     * Organizer: Create a new event + schedules via EventManagementService (Facade).
     * POST /api/events
     */
    public function store(StoreEventRequest $request)
    {
        if ($request->user()->role?->name === 'admin') {
            return response()->json(['message' => 'Unauthorized: Admins cannot create events.'], 403);
        }

        $event = $this->eventService->createEvent(
            $request->validated(),
            $request->user()
        );

        return response()->json([
            'message' => 'Event created successfully.',
            'event'   => $event,
        ], 201);
    }

    /**
     * Organizer: Update a draft or revision_requested event.
     * PUT /api/events/{id}
     */
    public function update(UpdateEventRequest $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $updated = $this->eventService->updateEvent($event, $request->validated());

        return response()->json([
            'message' => 'Event updated successfully.',
            'event'   => $updated,
        ]);
    }

    /**
     * Organizer: Publish an approved event (ApprovedState -> Published).
     * PATCH /api/events/{id}/publish
     */
    public function publish(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $event->state()->publish();

        return response()->json([
            'message' => 'Event is now published and open for registration.',
            'event'   => $event->fresh(['category', 'schedules', 'bannerImages']),
        ]);
    }

    /**
     * Organizer: Cancel an event with a required reason.
     * PATCH /api/events/{id}/cancel
     */
    public function cancel(Request $request, int $id)
    {
        $validated = $request->validate([
            'cancellation_reason' => 'required|string|min:10|max:500',
        ]);

        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $event->state()->cancel($validated['cancellation_reason']);

        return response()->json([
            'message' => 'Event has been cancelled.',
            'event'   => $event->fresh(),
        ]);
    }

    /**
     * Organizer: Mark an ended event as completed once all venues have ended and resources are returned.
     * PATCH /api/events/{id}/complete
     */
    public function complete(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $event->state()->complete();

        return response()->json([
            'message' => 'Event has been marked as completed.',
            'event'   => $event->fresh(['category', 'schedules', 'resourceAllocations.resource']),
        ]);
    }

    /**
     * Organizer: Delete a draft event permanently from the database.
     * DELETE /api/events/{id}
     */
    public function destroy(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $event->state()->delete();

        return response()->json([
            'message' => 'Draft event deleted successfully.',
        ]);
    }

    /**
     * Admin: Suspend an event (requires reason). Releases venues; keeps active resources on normal return flow.
     * PATCH /api/admin/events/{id}/suspend
     */
    public function suspend(Request $request, int $id)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $validated = $request->validate([
            'suspension_reason' => 'required|string|min:5|max:1000',
        ]);

        $event = Event::findOrFail($id);
        $event->state()->suspend($validated['suspension_reason']);

        return response()->json([
            'message' => 'Event has been suspended and booked venues released.',
            'event'   => $event->fresh(['category', 'schedules', 'resourceAllocations.resource']),
        ]);
    }

    private function applyFilters($query, Request $request)
    {
        // 1. Search by title or description
        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                ->orWhere('description', 'like', "%{$search}%");
            });
        }

        // 2. Filter by category
        if ($request->filled('category_id')) {
            $query->where('category_id', $request->category_id);
        }

        // 3. Filter by walk-in vs ticketed (?requires_registration=1 or 0)
        if ($request->has('requires_registration') && $request->requires_registration !== '') {
            $query->where('requires_registration', filter_var($request->requires_registration, FILTER_VALIDATE_BOOLEAN));
        }

        // 4. Filter by schedule date range (?date_from=2026-12-01&date_to=2026-12-31)
        if ($request->filled('date_from') || $request->filled('date_to')) {
            $query->whereHas('schedules', function ($q) use ($request) {
                if ($request->filled('date_from')) {
                    $q->whereDate('start_datetime', '>=', $request->date_from);
                }
                if ($request->filled('date_to')) {
                    $q->whereDate('start_datetime', '<=', $request->date_to);
                }
            });
        }

        return $query;
    }
}
