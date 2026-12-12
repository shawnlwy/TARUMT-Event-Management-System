<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.5 Participant & Capacity Management
 * Purpose:  Looks up a walk-in by university ID and gives them a free seat at the door.
 */

namespace App\Http\Controllers\Api;

use App\Exceptions\CheckInFailedException;
use App\Exceptions\RegistrationException;
use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use App\Policies\RegistrationPolicy;
use App\Services\Attendance\AttendanceService;
use App\Services\Attendance\CheckIn\ManualCheckInStrategy;
use App\Services\Registration\RegistrationService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Participant Management at the door: adding someone who turned up without
 * registering. The event's organiser types the person's university ID,
 * sees who it is, and adds them to a free seat — optionally checking them
 * in at the same time.
 */
class WalkInController extends Controller
{
    public function __construct(
        private RegistrationService $registrations,
        private AttendanceService $attendance,
        private ManualCheckInStrategy $manualStrategy,
        private RegistrationPolicy $policy,
    ) {
    }

    /**
     * GET /api/events/{event}/walk-ins/lookup?university_id= — who is this,
     * and are they already registered? Name, ID and faculty only.
     */
    public function lookup(Request $request, Event $event)
    {
        abort_unless($this->policy->manageEvent($request->user(), $event), 403);
        $data = $request->validate(['university_id' => ['required', 'string', 'max:30']]);

        $person = User::with('role:id,name')->where('university_id', trim($data['university_id']))->first();
        if (! $person) {
            return response()->json([
                'message' => 'No TAR UMT account has that ID.',
                'errors' => ['university_id' => ['No TAR UMT account has that ID.']],
            ], 422);
        }

        $existing = EventRegistration::where('event_id', $event->id)->where('user_id', $person->id)->first();

        return [
            'user_id' => $person->id,
            'full_name' => $person->full_name,
            'university_id' => $person->university_id,
            'faculty' => $person->faculty,
            'current_status' => $existing?->status,
            'waitlist_position' => $existing?->waitlist_position,
            'seats_left' => $this->registrations->seatsLeft($event),
            // Frozen waiting list: free seats are handed out at the door,
            // including to people from the list who turned up.
            'queue_frozen' => $this->registrations->queueFrozen($event),
        ];
    }

    /** POST /api/events/{event}/walk-ins {university_id, check_in?, schedule_id?} */
    public function store(Request $request, Event $event)
    {
        abort_unless($this->policy->manageEvent($request->user(), $event), 403);
        $data = $request->validate([
            'university_id' => ['required', 'string', 'max:30'],
            'check_in' => ['sometimes', 'boolean'],
            'schedule_id' => ['nullable', 'integer', Rule::exists('event_schedules', 'id')->where('event_id', $event->id)],
        ]);

        $person = User::where('university_id', trim($data['university_id']))->first();
        if (! $person) {
            return response()->json([
                'message' => 'No TAR UMT account has that ID.',
                'errors' => ['university_id' => ['No TAR UMT account has that ID.']],
            ], 422);
        }

        try {
            $registration = $this->registrations->registerWalkIn($event, $person);
        } catch (RegistrationException $e) {
            return $e->toResponse();
        }

        // Added and checked in at the same moment is the usual case at the
        // door. If the check-in itself can't happen (e.g. doors not open
        // yet), the seat is still theirs and the reason is reported.
        $checkInError = null;
        if ($request->boolean('check_in')) {
            try {
                $this->attendance->checkIn(
                    $this->manualStrategy,
                    $event,
                    ['registration_id' => $registration->id],
                    $request->user(),
                    $data['schedule_id'] ?? null,
                );
            } catch (CheckInFailedException $e) {
                $checkInError = $e->getMessage();
            }
        }

        return response()->json([
            'registration' => $registration->makeHidden('qr_token')->load('user:id,full_name,university_id'),
            'checked_in' => $request->boolean('check_in') && $checkInError === null,
            'check_in_error' => $checkInError,
        ], 201);
    }
}
