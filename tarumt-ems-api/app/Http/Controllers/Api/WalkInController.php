<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.5 Participant & Capacity Management
 *           Web Services between modules
 * Purpose:  Looks up a walk-in by university ID (through Module 1) and gives them a free seat at the door.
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
use App\Services\Integration\MemberDirectoryClient;
use App\Services\Integration\MemberDirectoryUnavailable;
use App\Services\Registration\RegistrationService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Participant Management at the door: adding someone who turned up without
 * registering. The event's organiser types the person's university ID,
 * sees who it is, and adds them to a free seat — optionally checking them
 * in at the same time.
 *
 * Who the ID belongs to is asked of Module 1 (Account Management), which
 * owns the accounts, through its member search web service. If Module 1
 * isn't configured or can't answer, the ID is looked up here instead, so the
 * desk never stops working. Each answer says which one was used.
 */
class WalkInController extends Controller
{
    public function __construct(
        private RegistrationService $registrations,
        private AttendanceService $attendance,
        private ManualCheckInStrategy $manualStrategy,
        private RegistrationPolicy $policy,
        private MemberDirectoryClient $members,
    ) {
    }

    /**
     * The account behind a university ID: Module 1's answer, or this
     * module's own lookup when Module 1 is unavailable.
     *
     * @return array{0: ?User, 1: string} the person, and 'module1' or 'local'
     */
    private function findPerson(Request $request, string $universityId): array
    {
        try {
            $userId = $this->members->findForWalkIn($universityId, $request->bearerToken());

            return [$userId ? User::with('role:id,name')->find($userId) : null, 'module1'];
        } catch (MemberDirectoryUnavailable $e) {
            // Logged only when Module 1 was meant to answer (URL set) but didn't.
            if (config('integration.member_service.search_url')) {
                report($e);
            }

            return [User::with('role:id,name')->where('university_id', $universityId)->first(), 'local'];
        }
    }

    private function notFound(string $directory)
    {
        // Module 1 answers only for active member and organiser accounts.
        $message = $directory === 'module1'
            ? 'No active TAR UMT member or organiser account has that ID.'
            : 'No TAR UMT account has that ID.';

        return response()->json(['message' => $message, 'errors' => ['university_id' => [$message]], 'directory' => $directory], 422);
    }

    /**
     * GET /api/events/{event}/walk-ins/lookup?university_id= — who is this,
     * and are they already registered? Name, ID and faculty only.
     */
    public function lookup(Request $request, Event $event)
    {
        abort_unless($this->policy->manageEvent($request->user(), $event), 403);
        $data = $request->validate(['university_id' => ['required', 'string', 'max:30']]);

        [$person, $directory] = $this->findPerson($request, trim($data['university_id']));
        if (! $person) {
            return $this->notFound($directory);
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
            'directory' => $directory, // 'module1' = answered by Module 1's web service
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

        [$person, $directory] = $this->findPerson($request, trim($data['university_id']));
        if (! $person) {
            return $this->notFound($directory);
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
            'directory' => $directory,
        ], 201);
    }
}
