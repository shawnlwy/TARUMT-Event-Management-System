<?php

/**
 * Contributor: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 * Scope: Event planning, approval, and resource routes are defined in event-planning.php.
 */

/**
 * Combined API Routes: Module 4 (Registration & Attendance) + Module 5 (Event Feedback & Evaluation)
 * Module 5 Author: Liew Je Yi
 */

use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AttendanceReportController;
use App\Http\Controllers\Api\EventAnalyticsController;
use App\Http\Controllers\Api\EventBrowseController;
use App\Http\Controllers\Api\EventRegistrationController;
use App\Http\Controllers\Api\EventScheduleController;
use App\Http\Controllers\Api\EventStaffController;
use App\Http\Controllers\Api\Integration\AttendanceServiceController;
use App\Http\Controllers\Api\Integration\EventVenueController;
use App\Http\Controllers\Api\Integration\RegistrationSummaryController;
use App\Http\Controllers\Api\WalkInController;
use App\Http\Controllers\Feedback\FeedbackAnalyticsController;
use App\Http\Controllers\Feedback\FeedbackAuthDemoController;
use App\Http\Controllers\Feedback\FeedbackFormController;
use App\Http\Controllers\Feedback\FeedbackQuestionController;
use App\Http\Controllers\Feedback\FeedbackSubmissionController;
use App\Http\Controllers\VenueController;
use App\Http\Controllers\Api\VenueBookingController;
use App\Http\Controllers\VenueFloorPlanController;
use App\Http\Controllers\VenueStatusChangeController;
use App\Support\IntegrationReply;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

require __DIR__.'/account.php';

// --- Module 5: Optional Bearer-Token Auth Helper (for Thunder Client / Postman testing) ---
Route::prefix('feedback-auth')->group(function () {
    Route::get('/demo-users', [FeedbackAuthDemoController::class, 'demoUsers']);
    Route::post('/login', [FeedbackAuthDemoController::class, 'login'])->middleware('throttle:10,1');
    Route::post('/logout', [FeedbackAuthDemoController::class, 'logout'])->middleware('auth:sanctum');
});

// --- Module 5: Inter-Module REST Web Service (Event & Organizer Rating Summary) ---
Route::get('/webservices/events/{eventId}/rating-summary', [FeedbackAnalyticsController::class, 'eventRatingSummaryWebService'])
    ->whereNumber('eventId');

// --- Module 4: Public read-only event browsing ---
Route::get('/registration/events', [EventBrowseController::class, 'index']);
Route::get('/registration/events/{event}', [EventBrowseController::class, 'show'])->middleware('admin.mfa');
Route::get('/events/{event}/schedules', [EventScheduleController::class, 'index']);

// --- Authenticated APIs (Module 4 + Module 5) ---
Route::middleware(['auth:sanctum', 'account.active', 'admin.mfa'])->group(function () {
    // ---------------------------------------------------------------------
    // Module 4: Attendee side — members, and organizers attending others' events
    // ---------------------------------------------------------------------
    Route::middleware('role:member,organizer')->group(function () {
        Route::get('/events/{event}/registration-preview', [EventRegistrationController::class, 'preview']);
        Route::post('/events/{event}/register', [EventRegistrationController::class, 'register'])
            ->middleware('throttle:30,1');
        Route::get('/my/registrations', [EventRegistrationController::class, 'mine']);
    });

    Route::get('/registrations/{registration}', [EventRegistrationController::class, 'show']);
    Route::get('/registrations/{registration}/queue', [EventRegistrationController::class, 'queue'])
        ->middleware('throttle:120,1');
    Route::get('/registrations/{registration}/qr-code', [EventRegistrationController::class, 'qrCode']);
    Route::get('/registrations/{registration}/calendar.ics', [EventRegistrationController::class, 'calendar']);
    Route::post('/registrations/{registration}/reissue', [EventRegistrationController::class, 'reissue'])
        ->middleware('throttle:10,1');
    Route::delete('/registrations/{registration}', [EventRegistrationController::class, 'cancel'])
        ->middleware('throttle:30,1');

    // Module 4: Event Staff applications
    Route::middleware('role:member')->group(function () {
        Route::post('/events/{event}/staff-applications', [EventStaffController::class, 'apply'])
            ->middleware('throttle:10,1');
        Route::delete('/events/{event}/staff-applications', [EventStaffController::class, 'withdraw']);
        Route::get('/my/staff-events', [EventStaffController::class, 'mine']);
    });

    // Module 4: At the door
    Route::middleware('role:organizer,admin,member')->group(function () {
        Route::get('/events/{event}/participants', [EventRegistrationController::class, 'participants']);
        Route::get('/events/{event}/attendance', [AttendanceController::class, 'index']);
        Route::get('/events/{event}/check-in-stats', [AttendanceController::class, 'stats']);
    });

    // Module 4: Event management read-only
    Route::middleware('role:organizer,admin')->group(function () {
        Route::get('/organizer/events', [EventRegistrationController::class, 'organizerEvents']);
        Route::get('/events/{event}/participants/export', [EventRegistrationController::class, 'exportRoster']);
        Route::get('/events/{event}/staff', [EventStaffController::class, 'index']);
        Route::get('/events/{event}/attendance-report', [AttendanceReportController::class, 'summary']);
        Route::get('/events/{event}/attendance-report/export', [AttendanceReportController::class, 'export']);

        // Event Analytics Dashboard — all of my events (every event for an admin)
        Route::get('/registration/analytics', [EventAnalyticsController::class, 'index']);
        Route::get('/registration/analytics/export', [EventAnalyticsController::class, 'export']);
    });

    // Module 4: QR Code Check-in
    Route::post('/events/{event}/check-in', [AttendanceController::class, 'checkIn'])
        ->middleware(['role:organizer,member', 'throttle:60,1']);

    // Module 4: Organizer-only mutations
    Route::middleware('role:organizer')->group(function () {
        Route::patch('/events/{event}/capacity', [EventRegistrationController::class, 'updateCapacity'])
            ->middleware('throttle:30,1');
        Route::delete('/events/{event}/attendance/{attendanceLog}', [AttendanceController::class, 'undo'])
            ->middleware('throttle:30,1');
        Route::get('/events/{event}/walk-ins/lookup', [WalkInController::class, 'lookup'])
            ->middleware('throttle:30,1');
        Route::post('/events/{event}/walk-ins', [WalkInController::class, 'store'])
            ->middleware('throttle:30,1');
        Route::patch('/events/{event}/staff/{eventStaff}', [EventStaffController::class, 'decide'])
            ->middleware('throttle:30,1');
    });

    // ---------------------------------------------------------------------
    // Module 5: Event Feedback & Evaluation Module (MVC + ORM + Observer)
    // ---------------------------------------------------------------------
    Route::prefix('feedback')->group(function () {
        // 1. Feedback Form Management
        Route::get('/forms', [FeedbackFormController::class, 'index']);
        Route::post('/forms', [FeedbackFormController::class, 'store']);
        Route::get('/forms/{formId}', [FeedbackFormController::class, 'show'])->whereNumber('formId');
        Route::put('/forms/{formId}', [FeedbackFormController::class, 'update'])->whereNumber('formId');
        Route::patch('/forms/{formId}/toggle-status', [FeedbackFormController::class, 'toggleStatus'])->whereNumber('formId');
        Route::get('/forms/{formId}/qr-code', [FeedbackFormController::class, 'qrCode'])->whereNumber('formId');
        Route::patch('/forms/{formId}/reflection', [FeedbackFormController::class, 'updateReflection'])->whereNumber('formId');
        Route::post('/forms/{formId}/send-reminders', [FeedbackFormController::class, 'sendReminders'])
            ->whereNumber('formId')
            ->middleware('throttle:5,1');
        Route::delete('/forms/{formId}', [FeedbackFormController::class, 'destroy'])->whereNumber('formId');

        // 2. Feedback Question Management
        Route::get('/forms/{formId}/questions', [FeedbackQuestionController::class, 'index'])->whereNumber('formId');
        Route::post('/forms/{formId}/questions', [FeedbackQuestionController::class, 'store'])->whereNumber('formId');
        Route::put('/forms/{formId}/questions/reorder', [FeedbackQuestionController::class, 'reorder'])->whereNumber('formId');
        Route::post('/forms/{formId}/sync-organizer-defaults', [FeedbackQuestionController::class, 'syncOrganizerDefaults'])->whereNumber('formId');
        Route::put('/questions/{questionId}', [FeedbackQuestionController::class, 'update'])->whereNumber('questionId');
        Route::delete('/questions/{questionId}', [FeedbackQuestionController::class, 'destroy'])->whereNumber('questionId');

        // 3, 4, 5. Feedback Submission, Event/Organizer Rating & Response Management
        Route::post('/forms/{formId}/submissions', [FeedbackSubmissionController::class, 'store'])->whereNumber('formId');
        Route::get('/forms/{formId}/submissions', [FeedbackSubmissionController::class, 'index'])->whereNumber('formId');
        Route::get('/my-submissions', [FeedbackSubmissionController::class, 'mySubmissions']);
        Route::put('/submissions/{submissionId}', [FeedbackSubmissionController::class, 'update'])->whereNumber('submissionId');
        Route::delete('/submissions/{submissionId}', [FeedbackSubmissionController::class, 'destroy'])->whereNumber('submissionId');

        // 6, 7, 8. Feedback Analysis, Statistics & Evaluation Report Export
        Route::get('/admin/overview', [FeedbackAnalyticsController::class, 'adminOverview']);
        Route::get('/forms/{formId}/analytics', [FeedbackAnalyticsController::class, 'show'])->whereNumber('formId');
        Route::get('/forms/{formId}/report/csv', [FeedbackAnalyticsController::class, 'exportCsv'])->whereNumber('formId');
    });
});

// --- Module 4 web service for other modules (module-to-module) ---
Route::prefix('integration/v1')
    ->middleware(['service', 'throttle:120,1'])
    ->group(function () {
        $notFound = fn (Request $request) => IntegrationReply::make($request, ['message' => 'Event or user not found.'], 404);

        Route::get('/events/{event}/attendance/{user}', [AttendanceServiceController::class, 'attendance'])->missing($notFound);
        Route::get('/events/{event}/summary', [AttendanceServiceController::class, 'summary'])->missing($notFound);
        Route::get('/events/{event}/attendees', [AttendanceServiceController::class, 'attendees'])->missing($notFound);
        Route::get('/users/{user}/attendance', [AttendanceServiceController::class, 'history'])->missing($notFound);
    });

Route::get('/integration/v1/events/{event}/venue', [EventVenueController::class, 'show'])
    ->whereNumber('event')
    ->middleware('throttle:120,1,venue-integration');


// Module 1 (Account Management) asks for the signed-in person's own
// registration summary, forwarding that person's Sanctum token — so this one
// authenticates the user, not a service key. See RegistrationSummaryController.
Route::get('/integration/v1/me/registration-summary', [RegistrationSummaryController::class, 'show'])
    ->middleware(['auth:sanctum', 'account.active', 'admin.mfa', 'throttle:60,1']);

Route::get('/venues/events/{id}/options', [VenueBookingController::class, 'index'])
    ->whereNumber('id')
    ->middleware(['auth:sanctum', 'account.active', 'admin.mfa', 'role:organizer']);

Route::get('/venues/availability', [VenueController::class, 'availability'])
    ->middleware(['auth:sanctum', 'account.active', 'admin.mfa', 'role:admin,organizer']);

Route::middleware(['auth:sanctum', 'account.active', 'admin.mfa', 'role:organizer,member'])->prefix('organizer/venues')->group(function () {
    Route::get('/{venueId}', [VenueController::class, 'organizerDetails'])->whereNumber('venueId');
    Route::get('/{venueId}/floor-plan', [VenueFloorPlanController::class, 'organizerPreview'])->whereNumber('venueId');
});

Route::middleware(['auth:sanctum', 'account.active', 'admin.mfa', 'role:admin'])->group(function () {
    Route::get('/venues', [VenueController::class, 'index']);
    Route::get('/venues/{venue}/status-changes', [VenueStatusChangeController::class, 'venue'])->whereNumber('venue');
    Route::get('/venue-bookings/{booking}/status-changes', [VenueStatusChangeController::class, 'booking'])->whereNumber('booking');
    Route::get('/venues/overview', [VenueController::class, 'overview']);
    Route::get('/venue-bookings', [VenueController::class, 'bookingIndex']);
    Route::post('/venue-bookings', [VenueController::class, 'storeBooking']);
    Route::get('/venues/{venueId}/bookings', [VenueController::class, 'bookings'])->whereNumber('venueId');
    Route::get('/venues/{venueId}/floor-plan', [VenueFloorPlanController::class, 'show'])->whereNumber('venueId');
    Route::put('/venues/{venueId}/floor-plan', [VenueFloorPlanController::class, 'update'])->whereNumber('venueId');
    Route::patch('/venues/{venueId}/floor-plan/type', [VenueFloorPlanController::class, 'updateType'])->whereNumber('venueId');
    Route::post('/venues/{venueId}/floor-plan/image', [VenueFloorPlanController::class, 'uploadImage'])->whereNumber('venueId');
    Route::post('/venues', [VenueController::class, 'store']);
    Route::put('/venues/{venueId}', [VenueController::class, 'update'])->whereNumber('venueId');
    Route::delete('/venues/{venueId}', [VenueController::class, 'destroy'])->whereNumber('venueId');
});

require __DIR__.'/event-planning.php';
