<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

class EventRegistrationSummaryService
{
    public function getSummary(string $token): array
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
            throw new RuntimeException(
                'Event registration service is unavailable.'
            );
        }

        $result = $response->json();

        if (
            ! is_array($result)
            || ($result['request_id'] ?? null) !== $requestId
            || ($result['status'] ?? null) !== 'success'
            || ($result['status_code'] ?? null) !== 200
            || ! is_string($result['response_timestamp'] ?? null)
        ) {
            throw new RuntimeException(
                'Invalid event registration service response.'
            );
        }

        $data = $result['data'] ?? null;

        if (! is_array($data)) {
            throw new RuntimeException(
                'Invalid event registration summary.'
            );
        }

        $fields = [
            'total_registered',
            'total_attended',
            'upcoming_events',
            'cancelled_registrations',
        ];

        $summary = [];

        foreach ($fields as $field) {
            if (
                ! isset($data[$field])
                || ! is_int($data[$field])
                || $data[$field] < 0
            ) {
                throw new RuntimeException(
                    'Invalid event registration summary.'
                );
            }

            $summary[$field] = $data[$field];
        }

        return $summary;
    }
}
