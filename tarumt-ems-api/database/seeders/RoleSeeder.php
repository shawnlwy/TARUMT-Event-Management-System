<?php

namespace Database\Seeders;

use App\Models\Role;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    /**
     * Seed the four roles the whole system relies on (student/staff/
     * organizer/admin). Idempotent so it's safe to run alongside whatever
     * the other modules add later.
     */
    public function run(): void
    {
        foreach (['student', 'staff', 'organizer', 'admin'] as $name) {
            Role::firstOrCreate(['name' => $name], ['description' => ucfirst($name)]);
        }
    }
}
