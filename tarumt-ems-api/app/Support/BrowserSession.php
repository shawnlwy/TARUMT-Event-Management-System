<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Support;

use Illuminate\Http\Request;
use Laravel\Sanctum\Sanctum;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\Response;

class BrowserSession
{
    public const TOKEN = 'ems_browser_token';

    public const MARKER = 'ems_browser_session';

    public const NAME = 'ems-browser';

    public const REMEMBER_DAYS = 30;

    public static function requested(Request $request): bool
    {
        return $request->header('X-EMS-Browser') === '1';
    }

    public static function secure(Request $request): bool
    {
        return $request->isSecure() || ! app()->environment('local', 'testing')
            || str_starts_with((string) $request->header('Origin'), 'https://');
    }

    public static function id(string $token): string
    {
        return explode('|', $token, 2)[0];
    }

    public static function revokePrevious(Request $request): void
    {
        $token = $request->cookie(self::TOKEN);
        if (! is_string($token) || $token === '') {
            return;
        }
        $model = Sanctum::$personalAccessTokenModel;
        $access = $model::findToken($token);
        if ($access && $access->name === self::NAME) {
            $access->delete();
        }
    }

    private static function cookies(Request $request, Response $response, string $token, string $marker, int $expiry): void
    {
        $secure = self::secure($request);
        $response->headers->setCookie(Cookie::create(self::TOKEN, $token, $expiry, '/api', null, $secure, true, false, Cookie::SAMESITE_STRICT));
        // This identifier is not an authentication credential.
        $response->headers->setCookie(Cookie::create(self::MARKER, $marker, $expiry, '/', null, $secure, false, false, Cookie::SAMESITE_STRICT));
    }

    public static function issue(Request $request, Response $response, string $token, bool $remember): void
    {
        self::cookies($request, $response, $token, self::id($token), $remember ? now()->addDays(self::REMEMBER_DAYS)->timestamp : 0);
    }

    public static function clear(Request $request, Response $response): void
    {
        self::cookies($request, $response, '', '', 1);
    }
}
