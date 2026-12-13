<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services\Integration;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

class Module4RegistrationApiClient
{
    public function fetchSummary(string $token): array
    {
        $url = config(
            'services.event_registration.summary_url'
        );

        if (empty($url)) {
            throw new RuntimeException(
                'Event registration service is not configured.'
            );
        }

        $requestId = (string) Str::uuid();

        $response = Http::acceptJson()
            ->withToken($token)
            ->withHeaders([
                'X-Request-ID' => $requestId,
                'X-Request-Timestamp' => now()->toIso8601String(),
            ])
            ->withoutRedirecting()
            ->connectTimeout(3)
            ->timeout(5)
            ->get($url);

        if ($response->status() !== 200) {
            throw new RuntimeException('Event registration service is unavailable.');
        }

        return ['request_id' => $requestId, 'response' => $response->json()];
    }
}
