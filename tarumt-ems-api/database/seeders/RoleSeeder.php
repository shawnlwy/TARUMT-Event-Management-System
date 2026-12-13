<?php

namespace Database\Seeders;

use App\Models\Role;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        Role::updateOrCreate(
            ['name' => 'admin'],
            ['description' => 'System administrator who manages users, venues, bookings and event approvals.']
        );

        Role::updateOrCreate(
            ['name' => 'member'],
            ['description' => 'Registered member who can browse and register for events, and submit feedback.']
        );

        Role::updateOrCreate(
            ['name' => 'organizer'],
            ['description' => 'Event organizer who can plan events, request venues, and manage registration and attendance.']
        );
    }
}
