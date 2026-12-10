<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call(RoleSeeder::class);

        if (app()->environment('local', 'testing')) {
            $this->call(AdminSeeder::class);

            // Module 4 demo data: organizer, members, events, registrations.
            $this->call(Module4DemoSeeder::class);
        }
    }
}
