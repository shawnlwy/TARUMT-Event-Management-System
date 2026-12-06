<?php

use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AttendanceReportController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\EventBrowseController;
use App\Http\Controllers\Api\EventRegistrationController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

// --- Minimal auth shim (test-only, see AuthController docblock) ---
Route::post('/login', [AuthController::class, 'login']);
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
});

// --- Module 4: Event Registration & Attendance Management ---

// Read-only event browsing is public (no login needed just to see what's on)
// — minimal, since full event CRUD is Module 2's scope. Everything that
// actually registers/checks someone in still requires auth:sanctum below.
Route::get('/events', [EventBrowseController::class, 'index']);
Route::get('/events/{event}', [EventBrowseController::class, 'show']);

Route::middleware('auth:sanctum')->group(function () {
    // Event Registration / Cancellation / Capacity / Waiting List
    Route::post('/events/{event}/register', [EventRegistrationController::class, 'register']);
    Route::delete('/registrations/{registration}', [EventRegistrationController::class, 'cancel']);
    Route::get('/my/registrations', [EventRegistrationController::class, 'mine']);
    Route::get('/registrations/{registration}/qr-code', [EventRegistrationController::class, 'qrCode']);

    // Participant Management (organizer/admin)
    Route::get('/events/{event}/participants', [EventRegistrationController::class, 'participants']);

    // QR Code Check-in / Attendance Tracking — rate-limited: mitigates
    // brute-forcing/replaying QR tokens against the check-in endpoint.
    Route::post('/events/{event}/check-in', [AttendanceController::class, 'checkIn'])
        ->middleware('throttle:20,1');
    Route::get('/events/{event}/attendance', [AttendanceController::class, 'index']);

    // Attendance Report Generation
    Route::get('/events/{event}/attendance-report', [AttendanceReportController::class, 'summary']);
    Route::get('/events/{event}/attendance-report/export', [AttendanceReportController::class, 'export']);
});
