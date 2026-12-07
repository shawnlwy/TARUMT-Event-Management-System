<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\EventApprovalController;
use App\Http\Controllers\Api\EventController;

Route::get('/categories', [EventController::class, 'categories']);
Route::get('/events', [EventController::class, 'index']);
Route::get('/events/{id}', [EventController::class, 'show']);

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

// Protected endpoints (requires Sanctum Bearer token) NO ROLE-BASED AUTHORIZATION YET
Route::middleware('auth:sanctum')->group(function () {
    // Organizer event management
    Route::get('/my-events', [EventController::class, 'myEvents']);
    Route::post('/events', [EventController::class, 'store']);
    Route::put('/events/{id}', [EventController::class, 'update']);
    Route::patch('/events/{id}/submit', [EventApprovalController::class, 'submit']);
    Route::patch('/events/{id}/publish', [EventController::class, 'publish']);
    Route::patch('/events/{id}/cancel', [EventController::class, 'cancel']);

    // Admin approval queue & review
    Route::get('/admin/events/pending', [EventApprovalController::class, 'pendingList']);
    Route::patch('/admin/events/{id}/review', [EventApprovalController::class, 'review']);
});