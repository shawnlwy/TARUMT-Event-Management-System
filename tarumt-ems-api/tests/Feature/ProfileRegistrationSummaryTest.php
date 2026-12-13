<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ProfileRegistrationSummaryTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/profile/registration-summary';
    private const PROVIDER = 'http://127.0.0.1:8003/api/integration/v1/me/registration-summary';

    public function test_profile_consumes_module4_with_the_signed_in_users_token(): void
    {
        config(['services.event_registration.summary_url' => self::PROVIDER]);
        $member = User::factory()->role('member')->create();
        $token = $member->createToken('test')->plainTextToken;
        $counts = ['total_registered' => 2, 'total_attended' => 1, 'upcoming_events' => 1, 'cancelled_registrations' => 0];

        Http::fake([self::PROVIDER => fn (Request $request) => Http::response([
            'request_id' => $request->header('X-Request-ID')[0],
            'status' => 'success',
            'status_code' => 200,
            'response_timestamp' => now()->toIso8601String(),
            'data' => $counts,
        ])]);

        $this->withToken($token)->getJson(self::URL)->assertOk()->assertExactJson(['data' => $counts]);
        Http::assertSent(fn (Request $request) => $request->url() === self::PROVIDER
            && $request->hasHeader('Authorization', 'Bearer '.$token)
            && $request->hasHeader('X-Request-ID')
            && $request->hasHeader('X-Request-Timestamp'));
    }

    public function test_unavailable_provider_is_not_reported_as_zero_counts(): void
    {
        config(['services.event_registration.summary_url' => self::PROVIDER]);
        Http::fake([self::PROVIDER => Http::response([], 503)]);
        $member = User::factory()->role('member')->create();
        $this->withToken($member->createToken('test')->plainTextToken)
            ->getJson(self::URL)->assertStatus(503)->assertJsonMissingPath('data');
    }

    public function test_admin_cannot_call_attendee_profile_summary(): void
    {
        Http::fake();
        $admin = User::factory()->role('admin')->create();
        $this->withToken($admin->createToken('test', ['*', \App\Services\TokenService::ADMIN_MFA_ABILITY])->plainTextToken)
            ->getJson(self::URL)->assertForbidden();
        Http::assertNothingSent();
    }
}
