<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Http\Middleware;

use App\Services\TokenService;
use App\Support\BrowserSession;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class EnsureAdminMfaVerified
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user('sanctum');
        if ($user && $user->hasRole('admin')) {
            $token = $user->currentAccessToken();
            if ($token instanceof PersonalAccessToken
                && TokenService::skipAdminMfaForLocalBrowser(BrowserSession::requested($request))
                && in_array(TokenService::LOCAL_ADMIN_ABILITY, $token->abilities ?? [], true)) {
                return $next($request);
            }
            // tokenCan() would accept the old wildcard ability. Check the actual persisted list.
            if (! $token instanceof PersonalAccessToken
                || ! in_array(TokenService::ADMIN_MFA_ABILITY, $token->abilities ?? [], true)) {
                return response()->json([
                    'message' => 'Administrator MFA is required. Sign in again.',
                    'code' => 'ADMIN_MFA_REQUIRED',
                ], 401)->header('Cache-Control', 'no-store, private');
            }
        }
        return $next($request);
    }
}
