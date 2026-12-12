<?php

namespace Tests;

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
    protected function registrationPayload(array $overrides = []): array
    {
        return $overrides;
    }
}
