<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Controllers;

use App\Contracts\RegistrationSummaryInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Client\ConnectionException;
use RuntimeException;

class ProfileRegistrationSummaryController extends Controller
{
    public function show(Request $request, RegistrationSummaryInterface $service): JsonResponse
    {
        $token = $request->bearerToken();

        if (! $token) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        try {
            return response()->json(['data' => $service->getSummary($token)])
                ->header('Cache-Control', 'no-store, private');
        } catch (ConnectionException|RuntimeException $exception) {
            return response()->json(['message' => 'Event registration service is currently unavailable.'], 503)
                ->header('Cache-Control', 'no-store, private');
        }
    }
}
