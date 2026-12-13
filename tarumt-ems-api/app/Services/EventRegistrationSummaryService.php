<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Contracts\RegistrationSummaryInterface;
use App\Services\Integration\Module4RegistrationApiClient;
use RuntimeException;

class EventRegistrationSummaryService implements RegistrationSummaryInterface
{
    public function __construct(private Module4RegistrationApiClient $client) {}

    public function getSummary(string $token): array
    {
        $exchange = $this->client->fetchSummary($token);
        $requestId = $exchange['request_id'];
        $result = $exchange['response'];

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
