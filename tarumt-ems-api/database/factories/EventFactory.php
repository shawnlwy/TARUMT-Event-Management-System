<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 * Purpose:  Test data factory for events.
 */

namespace Database\Factories;

use App\Models\EventCategory;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<\App\Models\Event>
 */
class EventFactory extends Factory
{
    public function definition(): array
    {
        return [
            'organizer_id' => User::factory()->role('organizer'),
            'category_id' => EventCategory::factory(),
            'title' => fake()->sentence(4),
            'description' => fake()->paragraph(),
            'max_capacity' => 2,
            'registration_deadline' => now()->addWeek(),
            'status' => 'published',
            'published_at' => now(),
        ];
    }

    /**
     * Event with no capacity limit tracked (treated as effectively unlimited
     * by the registration service when max_capacity is 0).
     */
    public function unlimitedCapacity(): static
    {
        return $this->state(fn (array $attributes) => ['max_capacity' => 0]);
    }
}
