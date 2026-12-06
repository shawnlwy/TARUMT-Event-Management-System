<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventRegistration;
use Illuminate\Http\Request;

/**
 * Read-only event listing used by Module 4's "browse events to register
 * for" screen.
 *
 * Deliberately minimal and read-only — full event CRUD/approval belongs to
 * Module 2 (Event Planning & Approval). This exists only so the
 * registration UI has something to list and link "Register" against.
 */
class EventBrowseController extends Controller
{
    public function index(Request $request)
    {
        $userId = $request->user()?->id;

        $events = Event::query()
            ->where('status', 'published')
            ->withCount(['registrations as registered_count' => fn ($q) => $q->where('status', 'registered')])
            ->withCount(['registrations as waitlisted_count' => fn ($q) => $q->where('status', 'waitlisted')])
            ->with('category')
            ->orderBy('published_at', 'desc')
            ->get();

        if ($userId) {
            $myStatusByEvent = EventRegistration::whereIn('event_id', $events->pluck('id'))
                ->where('user_id', $userId)
                ->where('status', '!=', 'cancelled')
                ->pluck('status', 'event_id');

            $events->each(fn (Event $event) => $event->my_status = $myStatusByEvent->get($event->id));
        }

        return $events;
    }

    public function show(Event $event)
    {
        $event->loadCount([
            'registrations as registered_count' => fn ($q) => $q->where('status', 'registered'),
            'registrations as waitlisted_count' => fn ($q) => $q->where('status', 'waitlisted'),
        ])->load('category', 'schedules');

        $event->my_registration = request()->user()
            ? EventRegistration::where('event_id', $event->id)
                ->where('user_id', request()->user()->id)
                ->first()
            : null;

        return $event;
    }
}
