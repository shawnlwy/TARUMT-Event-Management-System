<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services\Integration;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

class AttendanceApiClient
{
    public function fetchHistory(int $userId): array
    {
        $baseUrl = config('services.attendance.base_url');
        $key = config('services.attendance.key');

        if (empty($baseUrl) || empty($key)) {
            throw new RuntimeException(
                'Attendance service is not configured.'
            );
        }

        $url = rtrim($baseUrl, '/') . '/api/integration/v1/users/' . $userId . '/attendance';
        $requestId = (string) Str::uuid();

        $response = Http::acceptJson()
            ->withHeaders([
                'X-Service-Key' => $key,
                'X-Request-ID' => $requestId,
                'X-Request-Timestamp' => now()->toIso8601String(),
            ])
            ->withoutRedirecting()
            ->connectTimeout(3)
            ->timeout(5)
            ->get($url);

        if ($response->status() !== 200) {
            throw new RuntimeException('Attendance service is unavailable.');
        }

        return ['request_id' => $requestId, 'response' => $response->json()];
    }
}
