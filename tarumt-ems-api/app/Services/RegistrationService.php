<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Models\Role;
use App\Models\User;

class RegistrationService
{
    public function register(array $data): ?User
    {
        $memberRole = Role::where('name', 'member')
            ->first();

        if (! $memberRole) {
            return null;
        }

        return User::create([
            'role_id' => $memberRole->id,
            'university_id' => $data['university_id'],
            'full_name' => $data['full_name'],
            'email' => $data['email'],
            'password' => $data['password_hash'],
            'phone' => $data['phone'] ?? null,
            'faculty' => $data['faculty'] ?? null,
            'status' => 'active',
        ])->load('role');
    }
}
