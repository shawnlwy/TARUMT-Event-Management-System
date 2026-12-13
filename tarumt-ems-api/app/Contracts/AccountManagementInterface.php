<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Contracts;

use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

interface AccountManagementInterface
{
    public function getUsers(
        User $actor,
        ?string $search = null,
        ?string $role = null,
        ?string $status = null,
        string $sort = 'oldest',
        array $fields = []
    ): LengthAwarePaginator;

    public function getUser(
        User $actor,
        int $id
    ): User;

    public function createMember(User $actor, array $data): User;

    public function updateProfile(User $actor, int $id, array $data): User;

    public function archive(User $actor, int $id): User;

    public function restore(User $actor, int $id): User;

    public function changeRole(
        User $actor,
        int $id,
        string $roleName
    ): User;

    public function changeStatus(
        User $actor,
        int $id,
        string $status
    ): User;
}
