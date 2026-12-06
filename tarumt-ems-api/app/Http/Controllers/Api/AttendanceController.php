<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\CheckInFailedException;
use App\Http\Controllers\Controller;
use App\Http\Requests\CheckInRequest;
use App\Models\AttendanceLog;
use App\Models\Event;
use App\Policies\AttendancePolicy;
use App\Services\Attendance\AttendanceService;
use App\Services\Attendance\CheckIn\ManualCheckInStrategy;
use App\Services\Attendance\CheckIn\QrCheckInStrategy;
use Illuminate\Http\Request;

/**
 * Functions covered: QR Code Check-in, Attendance Tracking. QR Code
 * Generation lives on EventRegistrationController::qrCode (a registration
 * always has its token/QR ready as soon as it's created).
 */
class AttendanceController extends Controller
{
    public function __construct(
        private AttendanceService $attendance,
        private AttendancePolicy $policy,
        private QrCheckInStrategy $qrStrategy,
        private ManualCheckInStrategy $manualStrategy,
    ) {
    }

    /** POST /api/events/{event}/check-in */
    public function checkIn(CheckInRequest $request, Event $event)
    {
        abort_unless($this->policy->checkIn($request->user(), $event), 403);

        $strategy = $request->input('method') === 'manual' ? $this->manualStrategy : $this->qrStrategy;

        try {
            $log = $this->attendance->checkIn(
                $strategy,
                $event,
                $request->validated(),
                $request->user(),
                $request->integer('schedule_id') ?: null,
            );
        } catch (CheckInFailedException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return $log->load('registration.user:id,full_name,university_id');
    }

    /** GET /api/events/{event}/attendance */
    public function index(Request $request, Event $event)
    {
        abort_unless($this->policy->viewAttendance($request->user(), $event), 403);

        return AttendanceLog::query()
            ->whereHas('registration', fn ($q) => $q->where('event_id', $event->id))
            ->with(['registration.user:id,full_name,university_id', 'scanner:id,full_name'])
            ->orderByDesc('checked_in_at')
            ->get();
    }
}
