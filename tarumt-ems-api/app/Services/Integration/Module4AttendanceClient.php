<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Function: Inter-Module REST Web Service Consumption (Module 5 -> Module 4)
 * Purpose:  Consumes Module 4 (Event Registration & Attendance Management) REST Web Services
 *           authenticated with X-Service-Key (M4_SERVICE_KEY_MODULE5) to verify participant
 *           QR attendance, fetch registration/attendance turnout summaries, and list checked-in attendees.
 */

namespace App\Services\Integration;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Module 5's outbound REST Web Service client for Module 4 (Registration & Attendance).
 *
 * Contracts exposed by Module 4 (AttendanceServiceController):
 *   1. GET {MODULE4_SERVICE_URL}/api/integration/v1/events/{eventId}/attendance/{userId}
 *   2. GET {MODULE4_SERVICE_URL}/api/integration/v1/events/{eventId}/summary
 *   3. GET {MODULE4_SERVICE_URL}/api/integration/v1/events/{eventId}/attendees
 *   Header: X-Service-Key: {M4_SERVICE_KEY_MODULE5}
 *
 * Security & Resilience:
 *   - Sends X-Service-Key + X-Request-ID for module-level authentication & audit traceability.
 *   - Uses withoutRedirecting() + strict connectTimeout/timeout to guard against SSRF/slowloris hangs.
 *   - Never fatal: returns null when unconfigured or unreachable so callers can gracefully fall back.
 */
class Module4AttendanceClient
{
    /**
     * In-request cache so multiple checks for the same event/user during one HTTP request
     * do not issue redundant outbound HTTP calls.
     *
     * @var array<string, array<string, mixed>|null>
     */
    private array $requestCache = [];

    /**
     * Per-request circuit breaker: if Module 4 is unreachable on the first call,
     * skip further outbound attempts during the same request so lists never lag.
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
