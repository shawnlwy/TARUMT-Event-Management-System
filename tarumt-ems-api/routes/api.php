<?php

use App\Http\Controllers\VenueController;
use App\Http\Controllers\VenueFloorPlanController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

Route::get('/venues', [VenueController::class, 'index']);
Route::get('/venues/{venueId}/bookings', [VenueController::class, 'bookings'])->whereNumber('venueId');
Route::get('/venues/{venueId}/floor-plan', [VenueFloorPlanController::class, 'show'])->whereNumber('venueId');
Route::put('/venues/{venueId}/floor-plan', [VenueFloorPlanController::class, 'update'])->whereNumber('venueId');
Route::post('/venues', [VenueController::class, 'store']);
Route::put('/venues/{venueId}', [VenueController::class, 'update'])->whereNumber('venueId');
Route::delete('/venues/{venueId}', [VenueController::class, 'destroy'])->whereNumber('venueId');
