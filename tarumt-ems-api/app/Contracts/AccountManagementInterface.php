<?php

namespace App\Contracts;

use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

interface AccountManagementInterface
{
    public function getUsers(
        User $actor,
        ?string $search = null,
        ?string $role = null,
        ?string $status = null
    ): LengthAwarePaginator;

    public function getUser(
        User $actor,
        int $id
    ): User;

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
