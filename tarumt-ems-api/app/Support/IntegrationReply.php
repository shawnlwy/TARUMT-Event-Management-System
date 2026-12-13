<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  The IFA envelope (status, timeStamp, requestID) for Module 4's module-to-module responses.
 */

namespace App\Support;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Adds the three fields the Interface Agreement asks every response to carry,
 * in the same form as Module 3's venue service. The endpoint's own fields stay
 * at the top level with their old names, so existing consumers keep working.
 */
class IntegrationReply
{
    public static function make(Request $request, array $data, int $code = 200): JsonResponse
    {
        // Echo the caller's X-Request-ID. A missing or malformed one gets a new
        // id instead of a refusal, so no caller that worked before now fails.
        $requestId = (string) $request->header('X-Request-ID', '');
        $requestId = Str::isUuid($requestId) ? $requestId : (string) Str::uuid();

        return response()->json([
            'status' => $code < 400 ? 'S' : 'F',
            'timeStamp' => now('UTC')->format('Y-m-d H:i:s'),
            'requestID' => $requestId,
            ...$data,
        ], $code, ['X-Request-ID' => $requestId]);
    }
}
