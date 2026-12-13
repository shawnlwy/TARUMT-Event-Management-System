<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Unit;

use App\Services\EventRegistrationSummaryService;
use App\Services\Integration\Module4RegistrationApiClient;
use PHPUnit\Framework\TestCase;
use RuntimeException;

class RegistrationSummaryAdapterTest extends TestCase
{
    private function adapter(array $overrides = []): EventRegistrationSummaryService
    {
        $client = $this->createMock(Module4RegistrationApiClient::class);
        $client->expects($this->once())->method('fetchSummary')->with('test-token')->willReturn([
            'request_id' => 'request-1',
            'response' => array_replace([
                'request_id' => 'request-1',
                'status' => 'success',
                'status_code' => 200,
                'response_timestamp' => '2026-12-12T12:00:00+00:00',
                'data' => [
                    'total_registered' => 3, 'total_attended' => 1,
                    'upcoming_events' => 2, 'cancelled_registrations' => 0,
                    'unexpected_field' => 'not part of the contract',
                ],
            ], $overrides),
        ]);

        return new EventRegistrationSummaryService($client);
    }

    public function test_adapter_returns_only_the_four_supported_counts(): void
    {
        $this->assertSame([
            'total_registered' => 3, 'total_attended' => 1,
            'upcoming_events' => 2, 'cancelled_registrations' => 0,
        ], $this->adapter()->getSummary('test-token'));
    }

    public function test_mismatched_request_id_is_rejected(): void
    {
        $this->expectException(RuntimeException::class);
        $this->adapter(['request_id' => 'different'])->getSummary('test-token');
    }

    public function test_invalid_counts_are_rejected(): void
    {
        $this->expectException(RuntimeException::class);
        $this->adapter(['data' => [
            'total_registered' => -1, 'total_attended' => 1,
            'upcoming_events' => 2, 'cancelled_registrations' => 0,
        ]])->getSummary('test-token');
    }
}
