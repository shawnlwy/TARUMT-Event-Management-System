<?php
/**
 * Contributors: CHEE CHUUN MUN, LIM WEI YANG
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): CHEE CHUUN MUN, LIM WEI YANG
 */


/**
 * Contributor: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 * Scope: Event planning, approvals, categories, series, and resources.
 */

use App\Http\Controllers\Api\EventApprovalController;
use App\Http\Controllers\Api\EventCategoryController;
use App\Http\Controllers\Api\EventController;
use App\Http\Controllers\Api\EventImageController;
use App\Http\Controllers\Api\EventSeriesController;
use App\Http\Controllers\Api\EventStatusChangeController;
use App\Http\Controllers\Api\ResourceController;
use App\Http\Controllers\Api\VenueBookingController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'account.active', 'admin.mfa'])->group(function () {
    Route::middleware('role:organizer,admin')->group(function () {
        Route::get('/categories', [EventCategoryController::class, 'index']);
        Route::get('/events/calendar', [EventController::class, 'eventsByDateRange']);
        Route::get('/events/{id}', [EventController::class, 'show'])->whereNumber('id');
        Route::get('/resources', [ResourceController::class, 'index']);
        Route::patch('/venue-bookings/{booking}/cancel', [VenueBookingController::class, 'cancel']);
        Route::patch('/venue-bookings/{booking}/complete', [VenueBookingController::class, 'complete']);
    });

    Route::middleware('role:organizer')->group(function () {
        Route::get('/my-events', [EventController::class, 'myEvents']);
        Route::get('/organizer/upcoming-events', [EventController::class, 'upcomingCampusEvents']);
        Route::post('/events', [EventController::class, 'store']);
        Route::put('/events/{id}', [EventController::class, 'update']);
        Route::delete('/events/{id}', [EventController::class, 'destroy']);
        Route::post('/events/{id}/images', [EventImageController::class, 'store']);
        Route::delete('/events/{id}/images/{image}', [EventImageController::class, 'destroy']);
        Route::put('/events/{id}/resources', [ResourceController::class, 'syncEventResources']);
        Route::patch('/events/{id}/submit', [EventApprovalController::class, 'submit']);
        Route::patch('/events/{id}/unsubmit', [EventApprovalController::class, 'unsubmit']);
        Route::patch('/events/{id}/publish', [EventController::class, 'publish']);
        Route::patch('/events/{id}/complete', [EventController::class, 'complete']);
        Route::patch('/events/{id}/cancel', [EventController::class, 'cancel']);
        Route::patch('/resource-allocations/{allocation}/collect', [ResourceController::class, 'collect']);
        Route::patch('/resource-allocations/{allocation}/return', [ResourceController::class, 'submitReturn']);
        Route::patch('/resource-allocations/{allocation}/missing', [ResourceController::class, 'markMissing']);
        Route::patch('/resource-allocations/{allocation}/withdraw', [ResourceController::class, 'withdraw']);
        Route::post('/events/{id}/venue-bookings', [VenueBookingController::class, 'store']);
        Route::get('/series', [EventSeriesController::class, 'index']);
        Route::get('/series/organizer-search', [EventSeriesController::class, 'searchOrganizers']);
        Route::post('/series/{series}/co-organizers', [EventSeriesController::class, 'grantCoOrganizer']);
        Route::delete('/series/{series}/co-organizers/{user}', [EventSeriesController::class, 'revokeCoOrganizer']);
        Route::patch('/series/{series}/transfer', [EventSeriesController::class, 'transferOwnership']);
        Route::post('/series/{series}/attach-event', [EventSeriesController::class, 'attachEvent']);
    });

    Route::prefix('admin')->middleware('role:admin')->group(function () {
        Route::get('/events', [EventController::class, 'adminIndex']);
        Route::get('/events/status-changes', [EventStatusChangeController::class, 'index']);
        Route::get('/events/pending', [EventApprovalController::class, 'pendingList']);
        Route::patch('/events/{id}/review', [EventApprovalController::class, 'review']);
        Route::patch('/events/{id}/suspend', [EventController::class, 'suspend']);
        Route::patch('/events/{id}/resources/review', [ResourceController::class, 'reviewEventResources']);
        Route::post('/categories', [EventCategoryController::class, 'store']);
        Route::put('/categories/{category}', [EventCategoryController::class, 'update']);
        Route::delete('/categories/{category}', [EventCategoryController::class, 'destroy']);
        Route::post('/resources', [ResourceController::class, 'store']);
        Route::put('/resources/{resource}', [ResourceController::class, 'update']);
        Route::delete('/resources/{resource}', [ResourceController::class, 'destroy']);
        Route::patch('/resource-allocations/{allocation}/review', [ResourceController::class, 'reviewAllocation']);
        Route::get('/venue-bookings', [VenueBookingController::class, 'adminIndex']);
        Route::patch('/venue-bookings/complete-non-event', [VenueBookingController::class, 'completeNonEventBookings']);
        Route::get('/venue-bookings/{booking}/review-conflicts', [VenueBookingController::class, 'reviewConflicts']);
        Route::patch('/venue-bookings/{booking}/review', [VenueBookingController::class, 'review']);
    });
});
