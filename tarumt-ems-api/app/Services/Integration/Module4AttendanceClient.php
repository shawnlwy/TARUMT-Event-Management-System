<?php

/**
 * Author: Liew Je Yi
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: HTTP client that calls Module 4's integration API (with X-Service-Key)
 *              to verify QR attendance, get turnout counts, and fetch checked-in attendees.
 */

namespace App\Services\Integration;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Calls Module 4 (Registration & Attendance) over HTTP:
 *   - GET /api/integration/v1/events/{eventId}/attendance/{userId}
 *   - GET /api/integration/v1/events/{eventId}/summary
 *   - GET /api/integration/v1/events/{eventId}/attendees
 *
 * Returns null if Module 4 is not configured or temporarily unreachable, so callers
 * can safely fall back to local database queries without breaking the page.
 */
class Module4AttendanceClient
{
    /**
     * Remember results within the same page request so we don't call Module 4 twice for the same event.
     *
     * @var array<string, array<string, mixed>|null>
     */
    private array $requestCache = [];

    /**
     * If Module 4 can't be reached on the first call, skip extra HTTP calls during this request so lists stay fast.
     */
    private bool $serviceUnavailable = false;

    public function isConfigured(): bool
    {
        $base = $this->baseUrl();
        $key = $this->serviceKey();

        return $base !== '' && strlen($key) >= 32;
    }

    /**
     * Check whether a specific user is registered and scanned QR attendance for an event.
     *
     * @return array{source: string, request_id: string, registration_status: string, attended: bool, sessions_attended: int, session_count: int}|null
     */
    public function checkUserAttendance(int $eventId, int $userId): ?array
    {
        $cacheKey = "attendance:{$eventId}:{$userId}";
        if (array_key_exists($cacheKey, $this->requestCache)) {
            return $this->requestCache[$cacheKey];
        }

        $result = $this->getJson("/api/integration/v1/events/{$eventId}/attendance/{$userId}");
        if ($result === null) {
            return $this->requestCache[$cacheKey] = null;
        }

        $payload = $result['body'];
        if (!isset($payload['registration_status']) || !is_bool($payload['attended'] ?? null)) {
            Log::warning('Module 5 -> Module 4 attendance API returned invalid schema', [
                'event_id' => $eventId,
                'user_id' => $userId,
                'request_id' => $result['request_id'],
            ]);

            return $this->requestCache[$cacheKey] = null;
        }

        return $this->requestCache[$cacheKey] = [
            'source' => 'module4_rest_api',
            'request_id' => $result['request_id'],
            'registration_status' => (string) $payload['registration_status'],
            'attended' => (bool) $payload['attended'],
            'sessions_attended' => (int) ($payload['sessions_attended'] ?? 0),
            'session_count' => (int) ($payload['session_count'] ?? 0),
        ];
    }

    /**
     * Fetch registration and attendance summary counts for an event (used for response rate analytics).
     *
     * @return array{source: string, request_id: string, max_capacity: int, registered: int, waitlisted: int, cancelled: int, attended: int, attendance_rate: float}|null
     */
    public function getEventSummary(int $eventId): ?array
    {
        $cacheKey = "summary:{$eventId}";
        if (array_key_exists($cacheKey, $this->requestCache)) {
            return $this->requestCache[$cacheKey];
        }

        $result = $this->getJson("/api/integration/v1/events/{$eventId}/summary");
        if ($result === null) {
            return $this->requestCache[$cacheKey] = null;
        }

        $payload = $result['body'];
        if (!is_numeric($payload['registered'] ?? null) || !is_numeric($payload['attended'] ?? null)) {
            Log::warning('Module 5 -> Module 4 summary API returned invalid schema', [
                'event_id' => $eventId,
                'request_id' => $result['request_id'],
            ]);

            return $this->requestCache[$cacheKey] = null;
        }

        return $this->requestCache[$cacheKey] = [
            'source' => 'module4_rest_api',
            'request_id' => $result['request_id'],
            'max_capacity' => (int) ($payload['max_capacity'] ?? 0),
            'registered' => (int) $payload['registered'],
            'waitlisted' => (int) ($payload['waitlisted'] ?? 0),
            'cancelled' => (int) ($payload['cancelled'] ?? 0),
            'attended' => (int) $payload['attended'],
            'attendance_rate' => (float) ($payload['attendance_rate'] ?? 0.0),
        ];
    }

    /**
     * Fetch all checked-in attendee user IDs for an event (used to compute pending feedback count).
     *
     * @return array{source: string, request_id: string, event_ended: bool, session_count: int, attendee_user_ids: array<int, int>}|null
     */
    public function getEventAttendees(int $eventId): ?array
    {
        $cacheKey = "attendees:{$eventId}";
        if (array_key_exists($cacheKey, $this->requestCache)) {
            return $this->requestCache[$cacheKey];
        }

        $result = $this->getJson("/api/integration/v1/events/{$eventId}/attendees");
        if ($result === null) {
            return $this->requestCache[$cacheKey] = null;
        }

        $payload = $result['body'];
        if (!is_array($payload['attendees'] ?? null)) {
            Log::warning('Module 5 -> Module 4 attendees API returned invalid schema', [
                'event_id' => $eventId,
                'request_id' => $result['request_id'],
            ]);

            return $this->requestCache[$cacheKey] = null;
        }

        $userIds = [];
        foreach ($payload['attendees'] as $row) {
            if (is_array($row) && isset($row['user_id']) && is_numeric($row['user_id'])) {
                $userIds[] = (int) $row['user_id'];
            }
        }

        return $this->requestCache[$cacheKey] = [
            'source' => 'module4_rest_api',
            'request_id' => $result['request_id'],
            'event_ended' => (bool) ($payload['event_ended'] ?? false),
            'session_count' => (int) ($payload['session_count'] ?? 0),
            'attendee_user_ids' => array_values(array_unique($userIds)),
        ];
    }

    /**
     * Execute an authenticated GET request against Module 4's integration API.
     *
     * @return array{request_id: string, body: array<string, mixed>}|null
     */
    private function getJson(string $path): ?array
    {
        if (!$this->isConfigured() || $this->serviceUnavailable) {
            return null;
        }

        $url = $this->baseUrl() . $path;
        $requestId = (string) Str::uuid();
        $timeout = max(0.5, (float) config('integration.module4_service.timeout', 3));

        try {
            $response = Http::acceptJson()
                ->withHeaders([
                    'X-Service-Key' => $this->serviceKey(),
                    'X-Request-ID' => $requestId,
                    'X-Calling-Module' => 'module5-feedback',
                ])
                ->withoutRedirecting()
                ->connectTimeout(min(1.5, $timeout))
                ->timeout($timeout)
                ->get($url);
        } catch (ConnectionException $e) {
            $this->serviceUnavailable = true;
            Log::warning('Module 5 -> Module 4 REST Web Service unreachable; falling back to local DB', [
                'url' => $url,
                'request_id' => $requestId,
                'error' => $e->getMessage(),
            ]);

            return null;
        }

        if (!$response->successful() || !is_array($response->json())) {
            Log::warning('Module 5 -> Module 4 REST Web Service returned non-OK response; falling back to local DB', [
                'url' => $url,
                'request_id' => $requestId,
                'status' => $response->status(),
            ]);

            return null;
        }

        return [
            'request_id' => $requestId,
            'body' => $response->json(),
        ];
    }

    private function baseUrl(): string
    {
        return rtrim((string) config('integration.module4_service.base_url', ''), '/');
    }

    private function serviceKey(): string
    {
        return (string) config('integration.module4_service.key', '');
    }
}
