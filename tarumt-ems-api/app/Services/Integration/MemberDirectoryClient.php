<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 *           2.5 Participant & Capacity Management
 * Purpose:  Consumes Module 1's member search to find a walk-in by university ID.
 */

namespace App\Services\Integration;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Module 1 (Account Management) owns the accounts, so at the walk-in desk
 * Module 4 asks Module 1 who a university ID belongs to:
 *
 *   GET {MEMBER_SEARCH_URL}?match=university_id&search={id}
 *   Authorization: Bearer <the organiser's own token>
 *   X-Request-ID / X-Request-Timestamp  (Module 1 echoes both back)
 *
 * Module 1 answers only for active member and organiser accounts. The
 * answer is accepted only if it echoes this request's id and timestamp and
 * the account's university ID matches the one asked about.
 *
 * Returns the account's user id, or null when Module 1 found no one.
 * Throws MemberDirectoryUnavailable when Module 1 isn't configured, can't
 * be reached or answers badly — the caller then looks the ID up itself, so
 * the walk-in desk keeps working whatever state Module 1 is in.
 */
class MemberDirectoryClient
{
    public function findForWalkIn(string $universityId, ?string $token): ?int
    {
        $url = (string) config('integration.member_service.search_url');
        if ($url === '' || ! $token) {
            throw new MemberDirectoryUnavailable('Module 1 member search is not configured.');
        }

        $requestId = (string) Str::uuid();
        $timestamp = now()->format('Y-m-d\TH:i:sP');

        try {
            $response = Http::acceptJson()
                ->withToken($token)
                ->withHeaders(['X-Request-ID' => $requestId, 'X-Request-Timestamp' => $timestamp])
                ->withoutRedirecting()
                ->connectTimeout(2)
                ->timeout((float) config('integration.member_service.timeout', 3))
                ->get($url, ['match' => 'university_id', 'search' => $universityId]);
        } catch (ConnectionException $e) {
            throw new MemberDirectoryUnavailable('Module 1 member search could not be reached.', previous: $e);
        }

        if (! $response->ok()
            || $response->json('status') !== 'success'
            || $response->json('request_id') !== $requestId
            || $response->json('request_timestamp') !== $timestamp
            || ! is_array($response->json('data'))) {
            throw new MemberDirectoryUnavailable('Module 1 member search answered unexpectedly (HTTP '.$response->status().').');
        }

        $match = collect($response->json('data'))->first(
            fn ($m) => is_array($m) && is_int($m['id'] ?? null)
                && is_string($m['university_id'] ?? null)
                && strcasecmp($m['university_id'], $universityId) === 0
        );

        return $match['id'] ?? null;
    }
}
