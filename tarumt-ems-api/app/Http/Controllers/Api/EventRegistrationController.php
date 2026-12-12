<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.2 Registration Management & Cancellation
 *           2.3 Waiting List Management
 *           2.4 QR Code Ticket Generation
 *           2.5 Participant & Capacity Management
 * Purpose:  Register, preview, cancel, queue position, ticket QR/calendar/reissue, participant list, roster export and seat changes.
 */

namespace App\Http\Controllers\Api;

use App\Exceptions\RegistrationException;
use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Policies\RegistrationPolicy;
use App\Services\Calendar\IcsCalendarGenerator;
use App\Services\Integration\VenueServiceClient;
use App\Services\QrCode\QrCodeGenerator;
use App\Http\Requests\RegisterForEventRequest;
use App\Services\Feedback\FeedbackStatus;
use App\Services\Registration\RegistrationService;
use App\Support\Csv;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Functions covered: Event Registration, Registration Management &
 * Cancellation, Participant Management, Event Capacity Management, Waiting
 * List Management. The actual rules live in RegistrationService; this
 * controller is just HTTP plumbing + authorization.
 */
class EventRegistrationController extends Controller
{
    public function __construct(
        private RegistrationService $registrations,
        private RegistrationPolicy $policy,
        private QrCodeGenerator $qrCodeGenerator,
        private IcsCalendarGenerator $calendarGenerator,
        private VenueServiceClient $venues,
    ) {
    }

    /**
     * GET /api/events/{event}/registration-preview — what would happen if I
     * registered now (seat or queue position, clashes, blockers), plus the
     * account details the registration is made under.
     */
    public function preview(Request $request, Event $event)
    {
        $user = $request->user();

        // Same visibility as the event page itself: an unpublished event
        // (Module 2's draft) doesn't exist as far as attendees are concerned,
        // so its sessions, seats and timetable clashes aren't revealed here.
        $canView = $event->status === 'published'
            || $event->canBeManagedBy($user)
            || EventRegistration::where('event_id', $event->id)->where('user_id', $user->id)->exists();
        abort_unless($canView, 404);

        return $this->registrations->preview($event, $user) + [
            'attendee' => [
                'full_name' => $user->full_name,
                'university_id' => $user->university_id,
                'email' => $user->email,
                'faculty' => $user->faculty,
            ],
        ];
    }

    /** POST /api/events/{event}/register */
    public function register(RegisterForEventRequest $request, Event $event)
    {
        try {
            $registration = $this->registrations->register($event, $request->user(), $request->boolean('acknowledge_clash'));
        } catch (RegistrationException $e) {
            return $e->toResponse();
        }

        // 200 rather than 201: re-registering after a cancellation reuses
        // the existing row, so "created" wouldn't always be true.
        // The person's own new ticket.
        return response()->json($registration->makeVisible('qr_token'));
    }

    /** DELETE /api/registrations/{registration} — the participant, the event's organizer, or an admin */
    public function cancel(Request $request, EventRegistration $registration)
    {
        abort_unless($this->policy->cancel($request->user(), $registration), 403);

        try {
            return $this->registrations->cancel($registration, $request->user());
        } catch (RegistrationException $e) {
            return $e->toResponse();
        }
    }

    /** GET /api/registrations/{registration} — one registration in full (owner or admin) */
    public function show(Request $request, EventRegistration $registration)
    {
        abort_unless($this->policy->manage($request->user(), $registration), 403);

        $registration->refresh()->load([
            'user:id,full_name,university_id',
            'event.category',
            'event.organizer:id,full_name,email',
            'event.schedules' => fn ($q) => $q->orderBy('start_datetime'),
            'attendanceLogs:id,registration_id,schedule_id,checked_in_at',
        ]);

        // The QR token admits someone at the door — only its owner holds it,
        // even when an admin is looking at the registration.
        if ($this->policy->viewTicket($request->user(), $registration)) {
            $registration->makeVisible('qr_token');
        }

        // Where it is — for the ticket and the "add to calendar" links.
        $registration->event->venue = $registration->event->venueBookings()
            ->whereIn('status', ['approved', 'completed'])->with('venue:venue_id,venue_name')->orderBy('start_datetime')->first()?->venue;

        // Module 5 hand-off: "Give feedback" once it's over, for attendees.
        // Loaded onto the event already in hand — load('event.…') would reload
        // the event and drop its schedules, organiser and venue.
        $registration->event->load('feedbackForm:id,event_id,is_open,closes_at');
        app(FeedbackStatus::class)->attach(collect([$registration]), $registration->user_id);
        $registration->event->unsetRelation('feedbackForm');

        $registration->cancellable_until = $this->registrations->cancellableUntil($registration->event);
        $registration->cancellation_cutoff_hours = RegistrationService::CANCELLATION_CUTOFF_HOURS;

        return $registration;
    }

    /** GET /api/organizer/events — the events I organise (all events for an admin), with live numbers */
    public function organizerEvents(Request $request)
    {
        $user = $request->user(); // organizer or admin — the route's role middleware

        return Event::query()
            // Mine: events I organise, plus every edition of a Module 2
            // series I own (the series owner oversees all of them).
            ->when(! $user->hasRole('admin'), fn ($q) => $q->where(fn ($q) => $q
                ->where('organizer_id', $user->id)
                ->orWhereHas('series', fn ($s) => $s->where('owner_id', $user->id))))
            ->withCount([
                'registrations as registered_count' => fn ($q) => $q->where('status', 'registered'),
                'registrations as waitlisted_count' => fn ($q) => $q->where('status', 'waitlisted'),
                'registrations as cancelled_count' => fn ($q) => $q->where('status', 'cancelled'),
                // Staff applications waiting for this organiser's decision —
                // surfaced on the list so they aren't found only by opening
                // each event's Staff tab.
                'staff as pending_staff_count' => fn ($q) => $q->where('status', 'pending'),
            ])
            ->with(['category', 'schedules' => fn ($q) => $q->orderBy('start_datetime')])
            ->get()
            ->map(function (Event $event) {
                // Confirmed seats that checked in, the same count the
                // attendance report uses, so it can never exceed the seats.
                $event->checked_in_count = EventRegistration::where('event_id', $event->id)
                    ->where('status', 'registered')
                    ->whereHas('attendanceLogs')->count();
                $event->next_session_at = $event->schedules->first()?->start_datetime;
                $event->ends_at = $event->schedules->max('end_datetime');
                $event->session_count = $event->schedules->count();
                unset($event->schedules);

                return $event;
            })
            ->sortBy(fn (Event $e) => $e->next_session_at?->timestamp ?? PHP_INT_MAX)
            ->values();
    }

    /** GET /api/registrations/{registration}/queue — live place-in-line (owner or admin) */
    public function queue(Request $request, EventRegistration $registration)
    {
        abort_unless($this->policy->manage($request->user(), $registration), 403);

        return $this->registrations->queueSnapshot($registration);
    }

    /** GET /api/my/registrations */
    public function mine(Request $request)
    {
        // Include the event's sessions and this user's own attendance logs so
        // a student can see, per session, whether they've already checked in
        // (real event registration pages show this, not just a single
        // "registered" status for the whole event).
        $registrations = $request->user()
            ->registrations()
            ->with(['event.category', 'event.schedules', 'event.feedbackForm:id,event_id,is_open,closes_at', 'attendanceLogs:id,registration_id,schedule_id,checked_in_at'])
            ->orderByDesc('registered_at')
            ->get();

        app(FeedbackStatus::class)->attach($registrations, $request->user()->id);
        $registrations->each(fn (EventRegistration $r) => $r->event?->unsetRelation('feedbackForm'));

        return $registrations;
    }

    /** GET /api/registrations/{registration}/qr-code — SVG, owner or admin only */
    public function qrCode(Request $request, EventRegistration $registration)
    {
        abort_unless($this->policy->viewTicket($request->user(), $registration), 403);
        // Only a confirmed seat gets a working ticket — a waitlisted
        // registration has nothing to check in with yet.
        abort_unless($registration->status === 'registered', 422, 'Your ticket is issued once your seat is confirmed.');

        return response($this->qrCodeGenerator->renderSvg($registration->qr_token))
            ->header('Content-Type', 'image/svg+xml');
    }

    /** GET /api/registrations/{registration}/calendar.ics — owner or admin only */
    public function calendar(Request $request, EventRegistration $registration)
    {
        abort_unless($this->policy->viewTicket($request->user(), $registration), 403);
        abort_unless($registration->status === 'registered', 422, 'Only a confirmed seat can be added to your calendar.');

        $ics = $this->calendarGenerator->generate($registration->load('event.schedules'));

        abort_if($ics === null, 422, 'This event does not have a scheduled date yet.');

        return response($ics)
            ->header('Content-Type', 'text/calendar; charset=utf-8')
            ->header('Content-Disposition', 'attachment; filename="event-'.$registration->event_id.'.ics"');
    }

    /**
     * PATCH /api/events/{event}/capacity — Event Capacity Management
     * (the event's organizer). Raising capacity moves people
     * off the waiting list into the new seats immediately, in order.
     */
    public function updateCapacity(Request $request, Event $event)
    {
        abort_unless($this->policy->manageEvent($request->user(), $event), 403);

        $data = $request->validate([
            'max_capacity' => ['required', 'integer', 'min:0', 'max:100000'],
        ]);
        $seats = (int) $data['max_capacity'];

        // Web service call to Module 3 (Venue Booking): the room sets the
        // real upper limit. Done *before* the registration transaction, so
        // the event row is never held locked while waiting on the network.
        $venue = $this->venues->forEvent($event);
        if (! $venue->allows($seats)) {
            $message = $seats === 0
                ? "{$venue->venueName} holds {$venue->capacity} people, so the event can't have unlimited seats."
                : "{$venue->venueName} holds {$venue->capacity} people, so the event can't have more than {$venue->capacity} seats.";

            return response()->json([
                'message' => $message,
                'errors' => ['max_capacity' => [$message]],
                'venue_check' => $venue->toArray(),
            ], 422);
        }

        try {
            $event = $this->registrations->changeCapacity($event, $seats);
        } catch (RegistrationException $e) {
            return $e->toResponse();
        }

        return $event->only(['id', 'max_capacity']) + [
            'seats_left' => $this->registrations->seatsLeft($event),
            'venue_check' => $venue->toArray(),
        ];
    }

    /** GET /api/events/{event}/participants — organizer/admin participant management */
    public function participants(Request $request, Event $event)
    {
        abort_unless($this->policy->viewParticipants($request->user(), $event), 403);

        $status = $request->query('status');

        // Event staff check people in by name and ID; they don't need
        // anyone's email (data minimisation). Organizer and admin do.
        $userColumns = $this->policy->exportParticipants($request->user(), $event)
            ? 'user:id,full_name,university_id,email'
            : 'user:id,full_name,university_id';

        // Include each participant's attendance logs (which sessions they've
        // actually checked into) so the organizer's participant list can show
        // real attendance status, not just registration status.
        return EventRegistration::query()
            ->where('event_id', $event->id)
            ->when($status, fn ($q) => $q->where('status', $status))
            ->with([$userColumns, 'attendanceLogs:id,registration_id,schedule_id,checked_in_at,check_in_method'])
            ->orderBy('status')
            ->orderBy('waitlist_position')
            ->get()
            // The organizer can check people in manually; they never need
            // anyone's QR secret, and leaking the whole list of tokens would
            // let anyone with organizer access forge "scanned" check-ins.
            ->makeHidden('qr_token');
    }

    /**
     * GET /api/events/{event}/participants/export — the roster as CSV, for
     * name tags, catering counts or a printed door list before the event.
     * Confirmed seats first, then the waiting list in order.
     */
    public function exportRoster(Request $request, Event $event): StreamedResponse
    {
        abort_unless($this->policy->exportParticipants($request->user(), $event), 403);

        $rows = EventRegistration::where('event_id', $event->id)
            ->whereIn('status', ['registered', 'waitlisted'])
            ->with('user:id,full_name,university_id,email,faculty')
            ->withCount('attendanceLogs')
            ->get()
            ->sortBy(fn (EventRegistration $r) => [$r->status === 'registered' ? 0 : 1, $r->waitlist_position ?? 0, $r->user?->full_name])
            ->values();

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Status', 'Queue position', 'University ID', 'Full name', 'Email', 'Faculty', 'Registered at (MYT)', 'Sessions checked in']);
            foreach ($rows as $r) {
                fputcsv($out, array_map(Csv::safe(...), [
                    $r->status === 'registered' ? 'Confirmed' : 'Waiting list',
                    $r->waitlist_position ?? '',
                    $r->user?->university_id,
                    $r->user?->full_name,
                    $r->user?->email,
                    $r->user?->faculty,
                    $r->registered_at?->copy()->timezone('Asia/Kuala_Lumpur')->format('Y-m-d H:i'),
                    $r->attendance_logs_count,
                ]));
            }
            fclose($out);
        }, "roster-event-{$event->id}.csv", ['Content-Type' => 'text/csv']);
    }

    /** POST /api/registrations/{registration}/reissue — a new QR code; the old one stops working (owner only) */
    public function reissue(Request $request, EventRegistration $registration)
    {
        abort_unless($this->policy->viewTicket($request->user(), $registration), 403);

        try {
            $registration = $this->registrations->reissueTicket($registration);
        } catch (RegistrationException $e) {
            return $e->toResponse();
        }

        return response()->json(['message' => 'A new ticket has been issued. Your old QR code no longer works.', 'id' => $registration->id]);
    }
}
