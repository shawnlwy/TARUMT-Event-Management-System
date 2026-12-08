<?php

use App\Http\Controllers\Api\EventApprovalController;
use App\Http\Controllers\Api\EventController;
use App\Http\Controllers\Api\EventSeriesController;
use Illuminate\Support\Facades\Route;

// Public endpoints
Route::get('/categories', [EventController::class, 'categories']);
Route::get('/events', [EventController::class, 'index']);
Route::get('/events/calendar', [EventController::class, 'eventsByDateRange']);
Route::get('/events/{id}', [EventController::class, 'show']);

// Protected endpoints (requires Sanctum Bearer token)
Route::middleware('auth:sanctum')->group(function () {
    // Event Series Control (List, Grant/Revoke Co-Organizer, Retirement Handover)
    Route::get('/series', [EventSeriesController::class, 'index']);
    Route::post('/series/{series}/co-organizers', [EventSeriesController::class, 'grantCoOrganizer']);
    Route::delete('/series/{series}/co-organizers/{user}', [EventSeriesController::class, 'revokeCoOrganizer']);
    Route::patch('/series/{series}/transfer', [EventSeriesController::class, 'transferOwnership']);
    Route::post('/series/{series}/attach-event', [EventSeriesController::class, 'attachEvent']);
    
    // Organizer Event Management & Competitor Planning
    Route::get('/my-events', [EventController::class, 'myEvents']);
    Route::get('/organizer/upcoming-events', [EventController::class, 'upcomingCampusEvents']);
    Route::post('/events', [EventController::class, 'store']);
    Route::put('/events/{id}', [EventController::class, 'update']);
    Route::patch('/events/{id}/submit', [EventApprovalController::class, 'submit']);
    Route::patch('/events/{id}/publish', [EventController::class, 'publish']);
    Route::patch('/events/{id}/cancel', [EventController::class, 'cancel']);

    // Admin Master View & Approval Workflow
    Route::prefix('admin')->group(function () {
        Route::get('/events', [EventController::class, 'adminIndex']);
        Route::get('/events/pending', [EventApprovalController::class, 'pendingList']);
        Route::patch('/events/{id}/review', [EventApprovalController::class, 'review']);
    });
});