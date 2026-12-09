<?php

use App\Http\Controllers\Api\EventApprovalController;
use App\Http\Controllers\Api\EventCategoryController;
use App\Http\Controllers\Api\EventController;
use App\Http\Controllers\Api\EventSeriesController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Public endpoints (Read-only categories & published events)
Route::get('/categories', [EventCategoryController::class, 'index']);
Route::get('/events', [EventController::class, 'index']);
Route::get('/events/calendar', [EventController::class, 'eventsByDateRange']);
Route::get('/events/{id}', [EventController::class, 'show']);

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

Route::middleware('auth:sanctum')->group(function () {
    // Organizer event management & competitor planning
    Route::get('/my-events', [EventController::class, 'myEvents']);
    Route::get('/organizer/upcoming-events', [EventController::class, 'upcomingCampusEvents']);
    Route::post('/events', [EventController::class, 'store']);
    Route::put('/events/{id}', [EventController::class, 'update']);
    Route::patch('/events/{id}/submit', [EventApprovalController::class, 'submit']);
    Route::patch('/events/{id}/publish', [EventController::class, 'publish']);
    Route::patch('/events/{id}/cancel', [EventController::class, 'cancel']);

    // Event Series Control
    Route::get('/series', [EventSeriesController::class, 'index']);
    Route::post('/series/{series}/co-organizers', [EventSeriesController::class, 'grantCoOrganizer']);
    Route::delete('/series/{series}/co-organizers/{user}', [EventSeriesController::class, 'revokeCoOrganizer']);
    Route::patch('/series/{series}/transfer', [EventSeriesController::class, 'transferOwnership']);
    Route::post('/series/{series}/attach-event', [EventSeriesController::class, 'attachEvent']);

    // Admin master view, approval workflow & Category CRUD
    Route::prefix('admin')->group(function () {
        Route::get('/events', [EventController::class, 'adminIndex']);
        Route::get('/events/pending', [EventApprovalController::class, 'pendingList']);
        Route::patch('/events/{id}/review', [EventApprovalController::class, 'review']);

        Route::post('/categories', [EventCategoryController::class, 'store']);
        Route::put('/categories/{category}', [EventCategoryController::class, 'update']);
        Route::delete('/categories/{category}', [EventCategoryController::class, 'destroy']);
    });
});