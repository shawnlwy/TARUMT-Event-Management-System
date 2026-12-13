<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 * Purpose:  Lists published events (with seat/queue figures and calendar sessions) and shows one event.
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventStaff;
use App\Services\Registration\RegistrationService;
use Illuminate\Http\Request;

/**
 * Read-only event listing/detail used by Module 4's "browse events to
 * register for" screens.
 *
 * Deliberately read-only — full event CRUD/approval belongs to Module 2
 * (Event Planning & Approval), venues to Module 3. This only *reads* what
 * those modules store so an attendee can decide whether to register:
 * when, where, who's running it, how many seats are left, and whether
 * registration is still open.
 */
class EventBrowseController extends Controller
{
    public function __construct(private RegistrationService $registrations)
    {
    }

    public function index(Request $request)
    {
        // These routes are public, so no auth middleware resolves the user:
        // ask the Sanctum guard, which accepts the SPA session and a Bearer
        // token (Module 1's login) alike.
        $userId = $request->user('sanctum')?->id;

        $events = Event::query()
            ->where('status', 'published')
            ->withCount([
                'registrations as registered_count' => fn ($q) => $q->where('status', 'registered'),
                'registrations as waitlisted_count' => fn ($q) => $q->where('status', 'waitlisted'),
            ])
            ->with(['category', 'schedules' => fn ($q) => $q->orderBy('start_datetime')])
            ->get();

        $events->each(function (Event $event) {
            $this->decorate($event);
            // Every session's time, for the calendar view — a multi-session
            // event shows on each day it runs, not only its first.
            $event->calendar_sessions = $event->schedules
                ->map(fn ($s) => $s->only(['id', 'session_title', 'start_datetime', 'end_datetime']))
                ->values();
            unset($event->schedules); // only the derived summary is needed in the list
        });

        // Soonest first; events with no date yet go last.
        $events = $events->sortBy(fn (Event $e) => $e->next_session_at?->timestamp ?? PHP_INT_MAX)->values();

        if ($userId) {
            $mine = EventRegistration::whereIn('event_id', $events->pluck('id'))
                ->where('user_id', $userId)
                ->where('status', '!=', 'cancelled')
                ->get(['id', 'event_id', 'status', 'waitlist_position'])
                ->keyBy('event_id');

            $events->each(function (Event $event) use ($mine) {
                $event->my_status = $mine->get($event->id)?->status;
                $event->my_registration_id = $mine->get($event->id)?->id;
                $event->my_waitlist_position = $mine->get($event->id)?->waitlist_position;
            });
        }

        return $events;
    }

    public function show(Request $request, Event $event)
    {
        $user = $request->user('sanctum'); // public route: session or Bearer token

        $myRegistration = $user
            ? EventRegistration::where('event_id', $event->id)->where('user_id', $user->id)->first()
            : null;

        $myStaffApplication = $user
            ? EventStaff::where('event_id', $event->id)->where('user_id', $user->id)->first(['id', 'status', 'message', 'decided_at'])
            : null;

        $canViewStaffHistory = $user?->status === 'active'
            && $myStaffApplication?->status === 'approved'
            && in_array($event->status, ['completed', 'cancelled', 'suspended'], true);

        $canView = $event->status === 'published'
            || $myRegistration !== null
            || $canViewStaffHistory
            || ($user && $event->canBeManagedBy($user));


        abort_unless($canView, 404);

        $event->loadCount([
            'registrations as registered_count' => fn ($q) => $q->where('status', 'registered'),
            'registrations as waitlisted_count' => fn ($q) => $q->where('status', 'waitlisted'),
        ])->load([
            'category',
            'organizer:id,full_name,email,faculty',
            'schedules' => fn ($q) => $q->orderBy('start_datetime'),
            'venueBookings' => fn ($q) => $q->whereIn('status', ['approved', 'completed'])
                ->with('venue:venue_id,venue_name,status')
                ->orderBy('start_datetime')
                ->orderBy('id'),
        ]);

        $this->decorate($event);

        // Module 2's uploaded pictures, only for the page that shows them: the
        // register and participants pages read this endpoint too, and each file
        // can be 2 MB. Module 2's own rule applies: the cover is as public as
        // the page; photographs taken during the event show once it is
        // completed, or to whoever manages it.
        if ($request->boolean('pictures')) {
            $columns = ':id,event_id,type,image_data,caption,sort_order';
            $event->load('bannerImages'.$columns);
            if ($event->status === 'completed' || ($user && $event->canBeManagedBy($user))) {
                $event->load('galleryImages'.$columns);
            } else {
                $event->setRelation('galleryImages', collect());
            }
        }

        // The page is public; the organiser's email is for people who have
        // signed in (an attendee who needs to reach them), not for anyone —
        // or any scraper — that opens the link.
        if (! $user) {
            $event->organizer?->makeHidden('email');
        }

        $event->venue = $event->venueBookings->first()?->venue;
        unset($event->venueBookings);

        $event->my_registration = $myRegistration?->only([
            'id', 'status', 'waitlist_position', 'registered_at',
        ]);
        $event->is_organizer = $user && $event->isRunBy($user);
        // Module 4 Event Staff: where this staff member's application stands.
        $event->my_staff_application = $myStaffApplication;
        $event->cancellable_until = $this->registrations->cancellableUntil($event);
        $event->cancellation_cutoff_hours = RegistrationService::CANCELLATION_CUTOFF_HOURS;
        $event->queue_frozen = $this->registrations->queueFrozen($event);

        return $event;
    }

    /** Derived fields the attendee actually cares about. */
    private function decorate(Event $event): void
    {
        $first = $event->schedules->first();
        $last = $event->schedules->sortByDesc('end_datetime')->first();

        $event->next_session_at = $first?->start_datetime;
        $event->ends_at = $last?->end_datetime;
        $event->session_count = $event->schedules->count();

        // No limit is null (Module 2) or 0 (older rows).
        $event->seats_left = ! $event->max_capacity
            ? null
            : max(0, $event->max_capacity - $event->registered_count);

        // Registration really closes at whichever comes first: the
        // organiser's deadline, or the event actually starting.
        $deadline = $event->registration_deadline;
        $start = $first?->start_datetime;
        $event->registration_closes_at = match (true) {
            $deadline && $start => $deadline->lt($start) ? $deadline : $start,
            default => $deadline ?? $start,
        };

        $event->registration_state = match (true) {
            $event->status === 'cancelled' => 'cancelled',
            $last && $last->end_datetime->isPast() => 'ended',
            $first && $first->start_datetime->isPast() => 'started',
            $event->status !== 'published' => 'closed',
            // Module 2's "open to all" events take no registrations.
            $event->requires_registration === false => 'not_needed',
            $event->registration_deadline && $event->registration_deadline->isPast() => 'closed',
            $event->seats_left === 0 || $event->waitlisted_count > 0 => 'waitlist',
            default => 'open',
        };
    }
}
