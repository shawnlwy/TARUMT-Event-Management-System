<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Settings: service keys of calling modules and the Module 3 venue service URL.
 */

/*
|--------------------------------------------------------------------------
| Module 4 — web services between modules
|--------------------------------------------------------------------------
|
| Inbound: other modules call Module 4's /api/integration/v1/* endpoints
| with an `X-Service-Key` header. Each calling module gets its own key, so
| every call is attributable to a module and one key can be rotated without
| touching the others. Keys live in .env, never in code or the database.
|
| Outbound: Module 4 calls Module 3 (Venue Booking) to learn how many
| people the event's booked venue holds. If Module 3 isn't configured or
| doesn't answer, Module 4 carries on and says the check couldn't be made.
|
*/

return [

    // Keys other modules use to call Module 4. An empty key is disabled.
    'inbound_keys' => array_filter([
        'module1' => env('M4_SERVICE_KEY_MODULE1'),
        'module2' => env('M4_SERVICE_KEY_MODULE2'),
        'module3' => env('M4_SERVICE_KEY_MODULE3'),
        'module5' => env('M4_SERVICE_KEY_MODULE5'),
    ]),

    // Module 3 (Venue Booking) — the service Module 4 consumes.
    'venue_service' => [
        'base_url' => env('VENUE_SERVICE_URL'), // e.g. http://localhost:8001
        'key' => env('VENUE_SERVICE_KEY'),      // the key Module 3 issued to Module 4
        'timeout' => (float) env('VENUE_SERVICE_TIMEOUT', 3),
    ],

    // Module 5 (Feedback) — whether an event has an open feedback form, and
    // its average rating (FeedbackServiceClient).
    'feedback_service' => [
        'base_url' => env('FEEDBACK_SERVICE_URL'),
        'timeout' => (float) env('FEEDBACK_SERVICE_TIMEOUT', 3),
    ],

    // Module 1 (Account Management) — finds the person behind a university
    // ID at the walk-in desk (MemberDirectoryClient). The full URL of its
    // GET /api/members/search; unset, Module 4 looks the ID up itself.
    'member_service' => [
        'search_url' => env('MEMBER_SEARCH_URL'), // e.g. http://localhost:8001/api/members/search
        'timeout' => (float) env('MEMBER_SEARCH_TIMEOUT', 3),
    ],

    // Module 4 (Registration & Attendance) — the service Module 5 (Feedback & Evaluation) consumes.
    'module4_service' => [
        'base_url' => env('MODULE4_SERVICE_URL'), // e.g. http://127.0.0.1:8001 (separate artisan serve instance)
        'key' => env('M4_SERVICE_KEY_MODULE5'),   // shared 32+ char key verified by AuthenticateService
        'timeout' => (float) env('MODULE4_SERVICE_TIMEOUT', 3),
    ],

];
