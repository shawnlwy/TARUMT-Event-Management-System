<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Controllers;

use App\Contracts\AttendanceHistoryInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Client\ConnectionException;
use RuntimeException;

class ProfileAttendanceHistoryController extends Controller
{
    public function show(Request $request, AttendanceHistoryInterface $service): JsonResponse
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        try {
            return response()->json(['data' => $service->getHistory((int) $user->id)])
                ->header('Cache-Control', 'no-store, private');
        } catch (ConnectionException|RuntimeException $exception) {
            return response()->json(['message' => 'Attendance service is currently unavailable.'], 503)
                ->header('Cache-Control', 'no-store, private');
        }
    }
}
