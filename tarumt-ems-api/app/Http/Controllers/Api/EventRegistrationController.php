<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\RegistrationException;
use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Policies\RegistrationPolicy;
use App\Services\QrCode\QrCodeGenerator;
use App\Services\Registration\RegistrationService;
use Illuminate\Http\Request;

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
    ) {
    }

    /** POST /api/events/{event}/register */
    public function register(Request $request, Event $event)
    {
        try {
            $registration = $this->registrations->register($event, $request->user());
        } catch (RegistrationException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return $registration->fresh();
    }

    /** DELETE /api/registrations/{registration} */
    public function cancel(Request $request, EventRegistration $registration)
    {
        abort_unless($this->policy->manage($request->user(), $registration), 403);

        try {
            $registration = $this->registrations->cancel($registration);
        } catch (RegistrationException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return $registration;
    }

    /** GET /api/my/registrations */
    public function mine(Request $request)
    {
        return $request->user()
            ->registrations()
            ->with('event.category')
            ->orderByDesc('registered_at')
            ->get();
    }

    /** GET /api/registrations/{registration}/qr-code — SVG, owner or admin only */
    public function qrCode(Request $request, EventRegistration $registration)
    {
        abort_unless($this->policy->manage($request->user(), $registration), 403);

        return response($this->qrCodeGenerator->renderSvg($registration->qr_token))
            ->header('Content-Type', 'image/svg+xml');
    }

    /** GET /api/events/{event}/participants — organizer/admin participant management */
    public function participants(Request $request, Event $event)
    {
        abort_unless($this->policy->manageEvent($request->user(), $event), 403);

        $status = $request->query('status');

        return EventRegistration::query()
            ->where('event_id', $event->id)
            ->when($status, fn ($q) => $q->where('status', $status))
            ->with('user:id,full_name,university_id,email')
            ->orderBy('status')
            ->orderBy('waitlist_position')
            ->get();
    }
}
