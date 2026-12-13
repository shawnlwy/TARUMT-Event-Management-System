<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Checks the calling module's X-Service-Key (constant-time compare) for module-to-module calls.
 */

namespace App\Http\Middleware;

use App\Support\IntegrationReply;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

/**
 * Authenticates another module (not a person) calling Module 4's
 * integration API, by the `X-Service-Key` header.
 *
 * Security notes:
 *  - each module has its own key (config/integration.php), so a call can be
 *    traced to the module that made it and a leaked key revoked alone;
 *  - keys are compared with hash_equals() (constant time), so response
 *    timing can't be used to guess a key one character at a time;
 *  - keys shorter than 32 characters are refused as misconfiguration;
 *  - the calling module's name is put on the request (`service_module`) and
 *    every call is logged.
 */
class AuthenticateService
{
    private const MIN_KEY_LENGTH = 32;

    public function handle(Request $request, Closure $next): Response
    {
        $presented = (string) $request->header('X-Service-Key', '');

        foreach (config('integration.inbound_keys', []) as $module => $key) {
            if (is_string($key) && strlen($key) >= self::MIN_KEY_LENGTH && $presented !== '' && hash_equals($key, $presented)) {
                $request->attributes->set('service_module', $module);
                Log::info('Module 4 integration call', ['module' => $module, 'path' => $request->path()]);

                return $next($request);
            }
        }

        return IntegrationReply::make($request, ['message' => 'A valid X-Service-Key header is required.'], 401);
    }
}
