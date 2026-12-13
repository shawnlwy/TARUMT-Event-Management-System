<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Contracts\AttendanceHistoryInterface;
use App\Services\Integration\AttendanceApiClient;
use RuntimeException;

class AttendanceHistoryService implements AttendanceHistoryInterface
{
    public function __construct(private AttendanceApiClient $client) {}

    public function getHistory(int $userId): array
    {
        $exchange = $this->client->fetchHistory($userId);
        $result = $exchange['response'] ?? null;

        // Validate the actual Module 4 response contract, not the summary envelope.
        if (
            ! is_array($result)
            || ($result['user_id'] ?? null) !== $userId
            || ! is_array($result['events_attended'] ?? null)
            || ! array_is_list($result['events_attended'])
        ) {
            throw new RuntimeException('Invalid attendance service response.');
        }

        $history = [];

        foreach ($result['events_attended'] as $record) {
            if (
                ! is_array($record)
                || ! is_int($record['event_id'] ?? null)
                || $record['event_id'] <= 0
                || ! is_int($record['sessions_attended'] ?? null)
                || $record['sessions_attended'] < 0
                || ! is_int($record['session_count'] ?? null)
                || $record['session_count'] < 0
            ) {
                throw new RuntimeException('Invalid attendance history record.');
            }

            // Module 4 uses nullable relationships and schedule timestamps.
            foreach (['title', 'category', 'starts_at', 'ends_at'] as $field) {
                if (
                    ! array_key_exists($field, $record)
                    || ($record[$field] !== null && ! is_string($record[$field]))
                ) {
                    throw new RuntimeException('Invalid attendance history record.');
                }
            }

            // Only expose fields required by the profile feature.
            $history[] = [
                'event_id' => $record['event_id'],
                'title' => $record['title'],
                'category' => $record['category'],
                'starts_at' => $record['starts_at'],
                'ends_at' => $record['ends_at'],
                'sessions_attended' => $record['sessions_attended'],
                'session_count' => $record['session_count'],
            ];
        }

        return $history;
    }
}
