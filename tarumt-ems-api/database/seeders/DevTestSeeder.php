<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace Database\Seeders;

use App\Models\EventCategory;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DevTestSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Create Roles first so role_id exists
        $adminRole     = Role::firstOrCreate(['name' => 'admin'], ['description' => 'System Administrator']);
        $organizerRole = Role::firstOrCreate(['name' => 'organizer'], ['description' => 'Event Organizer']);
        Role::firstOrCreate(['name' => 'student'], ['description' => 'Student Participant']);

        // 2. Create sample Event Categories
        EventCategory::firstOrCreate(['name' => 'Workshop & Seminar'], ['description' => 'Tech talks and hands-on workshops']);
        EventCategory::firstOrCreate(['name' => 'Sports & Recreation'], ['description' => 'Campus tournaments and fitness']);
        EventCategory::firstOrCreate(['name' => 'Cultural & Arts'], ['description' => 'Performances and exhibitions']);

        // 3. Create a dummy Organizer (with role_id)
        $organizer = User::firstOrCreate(
            ['email' => 'organizer@tarumt.edu.my'],
            [
                'role_id'       => $organizerRole->id,
                'full_name'     => 'Lim Wei Jie (Organizer)',
                'university_id' => '24WMR12345',
                'faculty'       => 'FOCS',
                'password'      => Hash::make('password123'),
            ]
        );

        // 4. Create a dummy Admin (with role_id)
        $admin = User::firstOrCreate(
            ['email' => 'admin@tarumt.edu.my'],
            [
                'role_id'       => $adminRole->id,
                'full_name'     => 'Dr. Tan (DSA Admin)',
                'university_id' => 'STF001',
                'faculty'       => 'DSA',
                'password'      => Hash::make('password123'),
            ]
        );

        // 5. Generate Sanctum Bearer Tokens
        $orgToken   = $organizer->createToken('dev-organizer')->plainTextToken;
        $adminToken = $admin->createToken('dev-admin')->plainTextToken;

        $this->command->info('=== COPY THESE TOKENS FOR THUNDER CLIENT ===');
        $this->command->line("Organizer Token (ID {$organizer->id}): " . $orgToken);
        $this->command->line("Admin Token     (ID {$admin->id}): " . $adminToken);
    }
}