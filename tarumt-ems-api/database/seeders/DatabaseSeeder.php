<?php
/**
 * Contributors: CHEE CHUUN MUN, LIEW JE YI, TAN LI JUN, WEE JUN ZE
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): TAN LI JUN, CHEE CHUUN MUN, LIM WEI YANG, WEE JUN ZE, LIEW JE YI
 */


namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(RoleSeeder::class);

        if (app()->environment('local', 'testing')) {
            $this->call(AdminSeeder::class);

            // Module 4 demo data: organizer, members, events, registrations, event staff.
            $this->call(Module4DemoSeeder::class);
            $this->call(Module4StaffDemoSeeder::class);

            // Module 5 demo data: completed events, feedback forms, questions, evaluations.
            $this->call(FeedbackModuleSeeder::class);
            $this->call(MultiOrganizerDemoSeeder::class);
        }
    }
}
