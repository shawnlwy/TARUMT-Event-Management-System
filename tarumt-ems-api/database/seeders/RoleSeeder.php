<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use App\Models\Role;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        Role::firstOrCreate(
            ['name' => 'admin'],
            ['description' => 'System Administrator']
        );

        Role::firstOrCreate(
            ['name' => 'member'],
            ['description' => 'Registered Member']
        );

        Role::firstOrCreate(
            ['name' => 'organizer'],
            ['description' => 'Event Organizer']
        );
    }
}
