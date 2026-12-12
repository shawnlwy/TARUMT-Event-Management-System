<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Tests: suspended/inactive accounts are blocked.
 */

namespace Tests\Feature;

use App\Models\Event;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Account suspension (status column, owned by Module 1 / Account
 * Management) still has to be respected here: a suspended student
 * shouldn't be able to register for events or an organizer manage them
 * just because their session cookie predates the suspension.
 */
class AccountStatusTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_suspended_account_cannot_log_in(): void
    {
        // A known password, so the 422 below is the suspension, not a typo.
        $student = User::factory()->role('member')->suspended()->create(['password' => 'password']);

        $response = $this->postJson('/api/login', [
            'email' => $student->email,
            'password' => 'password',
        ]);

        $response->assertStatus(422);
        $this->assertGuest();
    }

    public function test_login_attempts_are_rate_limited(): void
    {
        $student = User::factory()->role('member')->create();

        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/login', ['email' => $student->email, 'password' => 'wrong-password']);
        }

        $response = $this->postJson('/api/login', ['email' => $student->email, 'password' => 'wrong-password']);

        $response->assertStatus(429);
    }

    public function test_an_account_suspended_mid_session_loses_access_immediately(): void
    {
        $student = User::factory()->role('member')->create();
        $event = Event::factory()->create();

        // Acting as the user simulates an already-issued session; suspending
        // afterwards must still cut access off on the very next request.
        $this->actingAs($student)->postJson("/api/events/{$event->id}/register", $this->registrationPayload())->assertOk();

        $student->update(['status' => 'suspended']);

        $this->actingAs($student)
            ->getJson('/api/my/registrations')
            ->assertStatus(403)
            ->assertJsonPath('message', 'Your account is not active.');
    }
}
