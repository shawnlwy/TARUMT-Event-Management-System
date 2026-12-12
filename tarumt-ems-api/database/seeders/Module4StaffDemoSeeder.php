<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  Demo account already approved as event staff.
 */

namespace Database\Seeders;

use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * One more member account for demonstrating Event Staff (apply →
 * organizer approves → check attendees in). Safe to run twice.
 *
 *   php artisan db:seed --class=Module4StaffDemoSeeder
 */
class Module4StaffDemoSeeder extends Seeder
{
    public function run(): void
    {
        $staff = User::firstOrCreate(
            ['email' => 'staff@tarumt.edu.my'],
            [
                'role_id' => Role::where('name', 'member')->value('id'),
                'university_id' => 'STF0000001',
                'full_name' => 'Demo Staff',
                'password' => Hash::make('password'),
                'faculty' => 'Faculty of Computing and Information Technology',
                'status' => 'active',
            ],
        );

        $this->command?->info("Demo helper (member): {$staff->email} / password");
    }
}
