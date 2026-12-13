<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Unit;

use App\Services\EventRegistrationSummaryService;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

class EventRegistrationSummaryServiceTest extends TestCase
{
    private string $url =
        'https://module4.example.test/api/registrations/my-summary';

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.event_registration.summary_url' => $this->url,
        ]);

        Http::preventStrayRequests();
    }

    public function test_can_consume_registration_summary(): void
    {
        Http::fake([
            $this->url => function (Request $request) {
                return Http::response([
                    'request_id' => $request->header('X-Request-ID')[0],
                    'status' => 'success',
                    'status_code' => 200,
                    'response_timestamp' => now()->toIso8601String(),
                    'data' => [
                        'total_registered' => 12,
                        'total_attended' => 8,
                        'upcoming_events' => 3,
                        'cancelled_registrations' => 1,
                    ],
                ], 200);
            },
        ]);

        $service = app(
            EventRegistrationSummaryService::class
        );

        $result = $service->getSummary('test-token');

        $this->assertSame(12, $result['total_registered']);
        $this->assertSame(8, $result['total_attended']);
        $this->assertSame(3, $result['upcoming_events']);
        $this->assertSame(
            1,
            $result['cancelled_registrations']
        );

        Http::assertSent(function (Request $request) {
            return $request->url() === $this->url
                && $request->method() === 'GET'
                && $request->hasHeader(
                    'Authorization',
                    'Bearer test-token'
                )
                && $request->hasHeader('X-Request-ID')
                && $request->hasHeader('X-Request-Timestamp');
        });
    }

    public function test_handles_unavailable_service(): void
    {
        Http::fake([
            $this->url => Http::response([
                'message' => 'Service unavailable.',
            ], 503),
        ]);

        $this->expectException(RuntimeException::class);

        $this->expectExceptionMessage(
            'Event registration service is unavailable.'
        );

        app(EventRegistrationSummaryService::class)
            ->getSummary('test-token');
    }

    public function test_rejects_invalid_response(): void
    {
        Http::fake([
            $this->url => Http::response([
                'unexpected_data' => true,
            ], 200),
        ]);

        $this->expectException(RuntimeException::class);

        $this->expectExceptionMessage(
            'Invalid event registration service response.'
        );

        app(EventRegistrationSummaryService::class)
            ->getSummary('test-token');
    }

    public function test_handles_missing_configuration(): void
    {
        config([
            'services.event_registration.summary_url' => null,
        ]);

        $this->expectException(RuntimeException::class);

        $this->expectExceptionMessage(
            'Event registration service is not configured.'
        );

        app(EventRegistrationSummaryService::class)
            ->getSummary('test-token');
    }
}
