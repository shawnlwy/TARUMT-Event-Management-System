<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace Database\Seeders;

use App\Models\Resource;
use Illuminate\Database\Seeder;

class ResourceSeeder extends Seeder
{
    public function run(): void
    {
        $resources = [
            [
                'name'           => 'Banquet Chair',
                'category'       => 'Furniture',
                'total_quantity' => 200,
                'status'         => 'available',
            ],
            [
                'name'           => 'Folding Table (6ft)',
                'category'       => 'Furniture',
                'total_quantity' => 40,
                'status'         => 'available',
            ],
            [
                'name'           => 'HD Projector & Screen',
                'category'       => 'Audio Visual',
                'total_quantity' => 8,
                'status'         => 'available',
            ],
            [
                'name'           => 'Wireless Handheld Microphone',
                'category'       => 'Audio Visual',
                'total_quantity' => 16,
                'status'         => 'available',
            ],
            [
                'name'           => 'Portable PA Speaker System',
                'category'       => 'Audio Visual',
                'total_quantity' => 6,
                'status'         => 'available',
            ],
            [
                'name'           => 'Extension Power Reel (10m)',
                'category'       => 'Electrical',
                'total_quantity' => 25,
                'status'         => 'available',
            ],
            [
                'name'           => 'Display Easel Stand',
                'category'       => 'Exhibition',
                'total_quantity' => 20,
                'status'         => 'available',
            ],
            [
                'name'           => 'Outdoor Canopy Tent (10x10ft)',
                'category'       => 'Logistics',
                'total_quantity' => 10,
                'status'         => 'available',
            ],
            [
                'name'           => 'Walkie-Talkie Set',
                'category'       => 'Communication',
                'total_quantity' => 15,
                'status'         => 'maintenance',
            ],
            [
                'name'           => 'Legacy Overhead Projector',
                'category'       => 'Audio Visual',
                'total_quantity' => 2,
                'status'         => 'retired',
            ],
        ];

        foreach ($resources as $resource) {
            Resource::firstOrCreate(
                ['name' => $resource['name']],
                [
                    'category'       => $resource['category'],
                    'total_quantity' => $resource['total_quantity'],
                    'status'         => $resource['status'],
                ]
            );
        }
    }
}
