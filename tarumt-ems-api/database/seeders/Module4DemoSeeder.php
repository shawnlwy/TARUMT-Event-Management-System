<?php

namespace Database\Seeders;

use App\Models\Event;
use App\Models\EventCategory;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Demo data for manually exercising Module 4 (Event Registration &
 * Attendance Management) in the browser: one organizer, a couple of
 * students, and a small-capacity published event so the waitlist path is
 * easy to trigger (max_capacity = 2).
 *
 * Scoped to this module only — does not touch other modules' demo data.
 */
class Module4DemoSeeder extends Seeder
{
    public function run(): void
    {
        $organizer = User::factory()->role('organizer')->create([
            'full_name' => 'Demo Organizer',
            'email' => 'organizer@tarumt.edu.my',
        ]);

        $students = User::factory()->role('student')->count(4)->create();

        $category = EventCategory::firstOrCreate(
            ['name' => 'Workshop'],
            ['description' => 'Hands-on workshops and training sessions']
        );

        $event = Event::factory()->create([
            'organizer_id' => $organizer->id,
            'category_id' => $category->id,
            'title' => 'Intro to Web Services Workshop',
            'description' => 'A demo event for testing registration, waitlist and QR check-in.',
            'max_capacity' => 2,
            'status' => 'published',
        ]);

        $this->command?->info("Demo organizer: organizer@tarumt.edu.my / password");
        $this->command?->info("Demo students: {$students->pluck('email')->implode(', ')} / password");
        $this->command?->info("Demo event #{$event->id}: {$event->title} (capacity 2)");
    }
}
