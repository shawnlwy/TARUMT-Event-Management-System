<?php
/**
 * Contributors: CHEE CHUUN MUN, TAN LI JUN, WEE JUN ZE
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): TAN LI JUN, CHEE CHUUN MUN, LIM WEI YANG, WEE JUN ZE, LIEW JE YI
 */


namespace Tests;

use App\Models\User;
use App\Services\TokenService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Module 1's roles (admin, member, organizer) are seeded into every
     * fresh test database, as UserFactory expects them to exist.
     */
    protected bool $seed = true;

    protected string $seeder = RoleSeeder::class;

    /**
     * The body of a registration request. Registering needs nothing from the
     * client except, when there's a timetable clash, an acknowledgement.
     */
    protected function actingAsMfaAdmin(User $user): static
    {
        $token = $user->createToken('test-mfa-session', [TokenService::ADMIN_MFA_ABILITY])->accessToken;
        return $this->actingAs($user->withAccessToken($token), 'sanctum');
    }

    protected function registrationPayload(array $overrides = []): array
    {
        return $overrides;
    }
}
