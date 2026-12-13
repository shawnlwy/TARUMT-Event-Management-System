<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

return [
    'skip_admin_mfa' => env('EMS_LOCAL_SKIP_ADMIN_MFA', false),
    'origins' => array_values(array_filter(array_map('trim', explode(',', env(
        'EMS_BROWSER_ORIGINS',
        in_array(env('APP_ENV'), ['local', 'testing'], true)
            ? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,'.env('APP_URL', '')
            : env('APP_URL', '')
    ))))),
];
