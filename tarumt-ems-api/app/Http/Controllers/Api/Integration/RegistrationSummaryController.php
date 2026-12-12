<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Exposed service: the signed-in user's registration summary, consumed by Module 1.
 */

namespace App\Http\Controllers\Api\Integration;

use App\Http\Controllers\Controller;
use App\Models\EventRegistration;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Module 4's web service for Module 1 (Account Management): a person's
 * registration summary, shown on their account / profile page.
 *
 * GET /api/integration/v1/me/registration-summary
 *
 * The contract is the one Module 1's EventRegistrationSummaryService
 * already consumes:
 *  - Module 1 forwards the signed-in user's own Sanctum token (Bearer), so
 *    the answer is only ever about the person who is asking — there is no
 *    user id in the URL that could be changed to read someone else's figures.
 *  - X-Request-ID is echoed back as `request_id`, so Module 1 can tell the
 *    answer belongs to the request it sent.
 *  - X-Request-Timestamp, when sent, must be within 5 minutes of this
 *    server's clock, so a captured request can't be replayed later.
 *  - Envelope: request_id, status, status_code, response_timestamp, data.
 *
 * Only four counts leave through here — no event titles, tickets or QR
 * tokens (data minimisation) — and the response is marked no-store.
 */
class RegistrationSummaryController extends Controller
{
    /** How far X-Request-Timestamp may be from this server's clock. */
    private const MAX_CLOCK_SKEW_SECONDS = 300;

    public function show(Request $request): JsonResponse
    {
        $requestId = $this->requestId($request);

        if (! $this->timestampIsFresh($request->header('X-Request-Timestamp'))) {
            return $this->envelope($requestId, 400, null, 'X-Request-Timestamp is not a valid time or is more than 5 minutes off.');
        }

        $userId = $request->user()->id;

        // A seat held for an event that is still going ahead. A registration
        // for an event Module 2 later cancelled is kept as 'registered' for
        // the record, but it isn't a registration the person still has.
        $held = EventRegistration::where('user_id', $userId)
            ->where('status', 'registered')
            ->whereHas('event', fn ($q) => $q->where('status', '!=', 'cancelled'));

        $data = [
            'total_registered' => (clone $held)->count(),
            // Checked in to at least one session (same rule as the attendance report).
            'total_attended' => (clone $held)->whereHas('attendanceLogs')->count(),
            // Published events with a session that hasn't ended yet.
            'upcoming_events' => (clone $held)
                ->whereHas('event', fn ($q) => $q->where('status', 'published')
                    ->whereHas('schedules', fn ($s) => $s->where('end_datetime', '>', now())))
                ->count(),
            'cancelled_registrations' => EventRegistration::where('user_id', $userId)
                ->where('status', 'cancelled')
                ->count(),
        ];

        return $this->envelope($requestId, 200, $data);
    }

    /**
     * The caller's request id when it is a sensible token, otherwise a new
     * one — it is echoed into the response, so arbitrary text is not.
     */
    private function requestId(Request $request): string
    {
        $id = (string) $request->header('X-Request-ID', '');

        return preg_match('/^[A-Za-z0-9\-_.]{1,100}$/', $id) ? $id : (string) Str::uuid();
    }

    /** No header is accepted (a plain browser call); a header must be fresh. */
    private function timestampIsFresh(?string $value): bool
    {
        if ($value === null || $value === '') {
            return true;
        }

        try {
            $sent = Carbon::parse($value);
        } catch (\Throwable) {
            return false;
        }

        return abs(now()->diffInSeconds($sent, false)) <= self::MAX_CLOCK_SKEW_SECONDS;
    }

    private function envelope(string $requestId, int $code, ?array $data, ?string $message = null): JsonResponse
    {
        $body = [
            'request_id' => $requestId,
            'status' => $code === 200 ? 'success' : 'error',
            'status_code' => $code,
            'response_timestamp' => now()->toIso8601String(),
        ];
        $body += $data !== null ? ['data' => $data] : ['message' => $message];

        return response()->json($body, $code)
            ->header('X-Request-ID', $requestId)
            ->header('Cache-Control', 'no-store, private');
    }
}
