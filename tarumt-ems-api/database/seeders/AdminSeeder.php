<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use App\Models\Role;
use Illuminate\Foundation\Auth\User;
use Illuminate\Support\Facades\Hash;

class AdminSeeder extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local', 'testing')) {
            throw new \RuntimeException(
                'AdminSeeder is only for local testing.'
            );
        }

        $adminRole = Role::where('name', 'admin')
            ->firstOrFail();

        $password = env('SEED_ADMIN_PASSWORD');

        if (!is_string($password) || strlen($password) < 12) {
            throw new \RuntimeException(
                'Set a strong SEED_ADMIN_PASSWORD in .env.'
            );
        }

        User::firstOrCreate(
            ['email' => 'admin@tarc.edu.com'],
            [
                'role_id' => $adminRole->id,
                'university_id' => 'ADMIN001',
                'full_name' => 'Lim Wei Yang',
                'password' => Hash::make($password),
                'status' => 'active',
            ]
        );
    }
}
