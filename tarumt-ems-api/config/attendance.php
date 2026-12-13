<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 *           2.8 Attendance Report Generation
 * Purpose:  Settings: check-in window and late-arrival threshold.
 */

return [
    /*
    | How early before a session starts its check-in desk opens. 30 minutes
    | matches how campus events actually open their doors. A local demo can
    | widen it (e.g. CHECKIN_OPENS_BEFORE_MINUTES=4320 for three days) so
    | scanning can be tried before the seeded events' real dates.
    */
    'opens_before_minutes' => (int) env('CHECKIN_OPENS_BEFORE_MINUTES', 30),

    /*
    | A check-in this many minutes after its session started counts as late.
    | The few minutes of grace keep the queue at the door from being flagged.
    */
    'late_after_minutes' => (int) env('CHECKIN_LATE_AFTER_MINUTES', 5),

    /*
    | Append-only record of undone check-ins (who undid what, when, why).
    */
    'audit_log' => env('ATTENDANCE_AUDIT_LOG', storage_path('logs/attendance-audit.log')),

    /*
    | The web app's address, for links in Module 4's emails and calendar
    | files. Same FRONTEND_URL and default as Module 1's app.frontend_url;
    | kept here because Laravel's own default (localhost:3000) would win
    | until Module 1's config/app.php is merged.
    */
    'frontend_url' => rtrim(env('FRONTEND_URL', 'http://localhost:5173'), '/'),
];
