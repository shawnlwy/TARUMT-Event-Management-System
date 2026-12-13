<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Middleware;

use App\Support\BrowserSession;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateBrowserSession
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! BrowserSession::requested($request)) {
            return $next($request);
        }

        $origin = $request->header('Origin');
        $fetchSite = $request->header('Sec-Fetch-Site');
        $safe = in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true);
        // Cookie authentication is only available to the same-origin browser client.
        if (($fetchSite !== null && $fetchSite !== 'same-origin')
            || (! $safe && ! $origin)
            || ($origin !== null && ! in_array($origin, config('ems_browser.origins', []), true))) {
            return new JsonResponse(['message' => 'Browser origin is not allowed.'], 403);
        }

        // Explicit bearer clients continue to use the existing Sanctum contract.
        $cookieAuthenticated = false;
        $token = $request->cookie(BrowserSession::TOKEN);
        $marker = $request->header('X-EMS-Session');
        if (! $request->bearerToken() && is_string($token) && $token !== '' && is_string($marker)) {
            if (! hash_equals(BrowserSession::id($token), $marker)) {
                return new JsonResponse(['message' => 'Browser session has changed.'], 409);
            }
            $request->headers->set('Authorization', 'Bearer '.$token);
            $cookieAuthenticated = true;
        }

        $response = $next($request);
        $response->headers->set('Cache-Control', 'no-store, private');
        if ($cookieAuthenticated && $response->isSuccessful() && $request->isMethod('POST')
            && $request->is('api/logout', 'api/password/change/verify')) {
            BrowserSession::clear($request, $response);
        }

        return $response;
    }
}
