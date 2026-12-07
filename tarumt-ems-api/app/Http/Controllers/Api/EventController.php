<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreEventRequest;
use App\Http\Requests\UpdateEventRequest;
use App\Models\Event;
use App\Models\EventCategory;
use App\Services\EventManagementService;
use Illuminate\Http\Request;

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
     * Public: Browse published events (supports ?category_id= and ?search=).
     * GET /api/events
     */
    public function index(Request $request)
    {
        $query = Event::with(['category', 'organizer:id,full_name,faculty', 'schedules'])
            ->where('status', 'published');

        if ($request->filled('category_id')) {
            $query->where('category_id', $request->category_id);
        }

        if ($request->filled('search')) {
            $query->where('title', 'like', '%' . $request->search . '%');
        }

        return response()->json($query->latest('published_at')->paginate(10));
    }

    /**
     * Organizer: List only events created by the logged-in user.
     * GET /api/my-events
     */
    public function myEvents(Request $request)
    {
        $events = Event::with(['category', 'schedules', 'approvals.admin:id,full_name'])
            ->where('organizer_id', $request->user()->id)
            ->latest()
            ->get();

        return response()->json(['data' => $events]);
    }

    /**
     * Public: View full event details.
     * GET /api/events/{id}
     */
    public function show(int $id)
    {
        $event = Event::with([
            'category',
            'organizer:id,full_name,university_id,faculty',
            'schedules',
            'approvals.admin:id,full_name',
        ])->findOrFail($id);

        return response()->json(['event' => $event]);
    }

    /**
     * Organizer: Create a new event + schedules via EventManagementService (Facade).
     * POST /api/events
     */
    public function store(StoreEventRequest $request)
    {
        $event = $this->eventService->createEvent(
            $request->validated(),
            $request->user()->id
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

        if ($request->user()->id !== $event->organizer_id) {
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

        if ($request->user()->id !== $event->organizer_id) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $event->state()->publish();

        return response()->json([
            'message' => 'Event is now published and open for registration.',
            'event'   => $event->fresh(['category', 'schedules']),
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

        if ($request->user()->id !== $event->organizer_id) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $event->state()->cancel($validated['cancellation_reason']);

        return response()->json([
            'message' => 'Event has been cancelled.',
            'event'   => $event->fresh(),
        ]);
    }
}