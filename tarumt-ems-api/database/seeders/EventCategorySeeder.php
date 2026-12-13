<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace Database\Seeders;

use App\Models\EventCategory;
use Illuminate\Database\Seeder;

class EventCategorySeeder extends Seeder
{
    public function run(): void
    {
        $categories = [
            [
                'name'        => 'Workshop & Seminar',
                'description' => 'Tech talks, industry sharing, and hands-on workshops.',
            ],
            [
                'name'        => 'Sports & Recreation',
                'description' => 'Campus tournaments, e-sports, and fitness activities.',
            ],
            [
                'name'        => 'Cultural & Arts',
                'description' => 'Performances, exhibitions, and cultural showcases.',
            ],
            [
                'name'        => 'Competition & Hackathon',
                'description' => 'Coding hackathons, case challenges, and academic contests.',
            ],
            [
                'name'        => 'Community & Charity',
                'description' => 'Volunteering drives, blood donation, and CSR initiatives.',
            ],
            [
                'name'        => 'Career & Networking',
                'description' => 'Career fairs, alumni panels, and recruitment talks.',
            ],
        ];

        foreach ($categories as $category) {
            EventCategory::firstOrCreate(
                ['name' => $category['name']],
                ['description' => $category['description']]
            );
        }
    }
}
