<?php

use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AttendanceReportController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\EventAnalyticsController;
use App\Http\Controllers\Api\EventBrowseController;
use App\Http\Controllers\Api\EventRegistrationController;
use App\Http\Controllers\Api\EventScheduleController;
use App\Http\Controllers\Api\EventStaffController;
use App\Http\Controllers\Api\WalkInController;
use App\Http\Controllers\Api\Integration\AttendanceServiceController;
use App\Http\Controllers\Api\Integration\RegistrationSummaryController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

// --- Minimal auth shim (test-only, see AuthController docblock) ---
// Throttled: without this, the endpoint is an open door for a scripted
// password-guessing attack against every seeded account.
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
});

// --- Module 4: Event Registration & Attendance Management ---

// Read-only event browsing is public (no login needed just to see what's on)
// — minimal, since full event CRUD is Module 2's scope. Everything that
// actually registers/checks someone in still requires auth:sanctum below.
// Under /registration so it never collides with Module 2's own
// GET /api/events and /api/events/{id}: this view adds the seat, queue and
// registration figures Module 4's pages need.
Route::get('/registration/events', [EventBrowseController::class, 'index']);
Route::get('/registration/events/{event}', [EventBrowseController::class, 'show']);
Route::get('/events/{event}/schedules', [EventScheduleController::class, 'index']);

// `account.active` re-checks the account's current status on every request
// (not just at login) — see EnsureAccountIsActive's docblock for why a
// suspended account shouldn't keep acting through an already-issued session.
Route::middleware(['auth:sanctum', 'account.active'])->group(function () {
    // ---------------------------------------------------------------------
    // Attendee side — members, and organizers attending someone
    // else's event. Admin accounts manage events; they don't attend them.
    // ---------------------------------------------------------------------
    Route::middleware('role:member,organizer')->group(function () {
        // Event Registration / Cancellation / Waiting List — throttled: a
        // compromised or scripted account shouldn't be able to hammer the
        // waitlist/capacity logic at unlimited speed.
        Route::get('/events/{event}/registration-preview', [EventRegistrationController::class, 'preview']);
        Route::post('/events/{event}/register', [EventRegistrationController::class, 'register'])
            ->middleware('throttle:30,1');
        Route::get('/my/registrations', [EventRegistrationController::class, 'mine']);
    });

    // One registration — its owner, or an admin looking into a problem
    // (read-only); the ticket QR/calendar are the owner's alone.
    // RegistrationPolicy decides per request.
    Route::get('/registrations/{registration}', [EventRegistrationController::class, 'show']);
    Route::get('/registrations/{registration}/queue', [EventRegistrationController::class, 'queue'])
        ->middleware('throttle:120,1');
    Route::get('/registrations/{registration}/qr-code', [EventRegistrationController::class, 'qrCode']);
    Route::get('/registrations/{registration}/calendar.ics', [EventRegistrationController::class, 'calendar']);
    Route::post('/registrations/{registration}/reissue', [EventRegistrationController::class, 'reissue'])
        ->middleware('throttle:10,1');
    // Cancel: the attendee themselves, or the event's organizer removing a
    // participant (RegistrationPolicy::cancel).
    Route::delete('/registrations/{registration}', [EventRegistrationController::class, 'cancel'])
        ->middleware('throttle:30,1');

    // ---------------------------------------------------------------------
    // Event Staff — a member applies to help run an event.
    // ---------------------------------------------------------------------
    Route::middleware('role:member')->group(function () {
        Route::post('/events/{event}/staff-applications', [EventStaffController::class, 'apply'])
            ->middleware('throttle:10,1');
        Route::delete('/events/{event}/staff-applications', [EventStaffController::class, 'withdraw']);
        Route::get('/my/staff-events', [EventStaffController::class, 'mine']);
    });

    // ---------------------------------------------------------------------
    // At the door — reading: the organizer, staff approved for the event,
    // and admins (read-only). The policies decide per event.
    // ---------------------------------------------------------------------
    Route::middleware('role:organizer,admin,member')->group(function () {
        Route::get('/events/{event}/participants', [EventRegistrationController::class, 'participants']);
        Route::get('/events/{event}/attendance', [AttendanceController::class, 'index']);
        Route::get('/events/{event}/check-in-stats', [AttendanceController::class, 'stats']);
    });

    // ---------------------------------------------------------------------
    // Event management — reading: organizers (their own events, enforced
    // by the policies) and admins (every event, read-only oversight).
    // ---------------------------------------------------------------------
    Route::middleware('role:organizer,admin')->group(function () {
        Route::get('/organizer/events', [EventRegistrationController::class, 'organizerEvents']);
        Route::get('/events/{event}/participants/export', [EventRegistrationController::class, 'exportRoster']);
        Route::get('/events/{event}/staff', [EventStaffController::class, 'index']);

        // Attendance Report Generation
        Route::get('/events/{event}/attendance-report', [AttendanceReportController::class, 'summary']);
        Route::get('/events/{event}/attendance-report/export', [AttendanceReportController::class, 'export']);

        // Event Analytics Dashboard — all of my events (every event for an admin)
        Route::get('/registration/analytics', [EventAnalyticsController::class, 'index']);
        Route::get('/registration/analytics/export', [EventAnalyticsController::class, 'export']);
    });

    // QR Code Check-in / Attendance Tracking — the organizer or approved
    // event staff (AttendancePolicy). Rate-limited (60 a minute: a busy
    // door scans one person every second or two, while a 64-character
    // random token can't be guessed at any rate) to stop scripted replaying
    // of tokens against the endpoint.
    Route::post('/events/{event}/check-in', [AttendanceController::class, 'checkIn'])
        ->middleware(['role:organizer,member', 'throttle:60,1']);

    // ---------------------------------------------------------------------
    // Event management — changing things: the event's organizer only.
    // ---------------------------------------------------------------------
    Route::middleware('role:organizer')->group(function () {
        // Event Capacity Management
        Route::patch('/events/{event}/capacity', [EventRegistrationController::class, 'updateCapacity'])
            ->middleware('throttle:30,1');

        // Undo a mistaken check-in (audited).
        Route::delete('/events/{event}/attendance/{attendanceLog}', [AttendanceController::class, 'undo'])
            ->middleware('throttle:30,1');

        // Walk-ins at the door — lookup is throttled so it can't be used to
        // enumerate student IDs.
        Route::get('/events/{event}/walk-ins/lookup', [WalkInController::class, 'lookup'])
            ->middleware('throttle:30,1');
        Route::post('/events/{event}/walk-ins', [WalkInController::class, 'store'])
            ->middleware('throttle:30,1');

        // Event Staff — approve / reject an application, or remove a helper.
        Route::patch('/events/{event}/staff/{eventStaff}', [EventStaffController::class, 'decide'])
            ->middleware('throttle:30,1');
    });
});

// --- Module 4 web service for other modules (module-to-module) ----------
// Called by another module's server, not a browser: authenticated by an
// X-Service-Key per calling module (AuthenticateService), read-only,
// versioned (/v1) so the contract can change without breaking callers.
Route::prefix('integration/v1')
    ->middleware(['service', 'throttle:120,1'])
    ->group(function () {
        Route::get('/events/{event}/attendance/{user}', [AttendanceServiceController::class, 'attendance']);
        Route::get('/events/{event}/summary', [AttendanceServiceController::class, 'summary']);
        Route::get('/events/{event}/attendees', [AttendanceServiceController::class, 'attendees']);
        Route::get('/users/{user}/attendance', [AttendanceServiceController::class, 'history']);
    });

// Module 1 (Account Management) asks for the signed-in person's own
// registration summary, forwarding that person's Sanctum token — so this one
// authenticates the user, not a service key. See RegistrationSummaryController.
Route::get('/integration/v1/me/registration-summary', [RegistrationSummaryController::class, 'show'])
    ->middleware(['auth:sanctum', 'account.active', 'throttle:60,1']);
