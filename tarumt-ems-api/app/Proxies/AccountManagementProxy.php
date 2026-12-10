<?php

namespace App\Proxies;

use App\Contracts\AccountManagementInterface;
use App\Models\User;
use App\Services\AccountManagementService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class AccountManagementProxy implements AccountManagementInterface
{
    private AccountManagementService $service;

    public function __construct(
        AccountManagementService $service
    ) {
        $this->service = $service;
    }

    private function checkPermission(User $actor): void
    {
        if ($actor->status !== 'active') {
            abort(403, 'Your account is not active.');
        }

        if ($actor->role?->name !== 'admin') {
            abort(403, 'You do not have permission.');
        }
    }

    private function checkTarget(
        User $actor,
        int $id
    ): void {
        if ($actor->id === $id) {
            abort(403, 'You cannot perform this action on your own account.');
        }

        $target = $this->service->getUser($actor, $id);

        if ($target->role?->name === 'admin') {
            abort(403, 'Administrator accounts cannot be modified here.');
        }
    }

    public function getUsers(
        User $actor,
        ?string $search = null,
        ?string $role = null,
        ?string $status = null
    ): LengthAwarePaginator {
        $this->checkPermission($actor);

        return $this->service->getUsers($actor, $search, $role, $status);
    }

    public function getUser(
        User $actor,
        int $id
    ): User {
        $this->checkPermission($actor);

        return $this->service->getUser($actor, $id);
    }

    public function changeRole(
        User $actor,
        int $id,
        string $roleName
    ): User {
        $this->checkPermission($actor);
        $this->checkTarget($actor, $id);

        if (! in_array($roleName, ['member', 'organizer'], true)) {
            abort(422, 'Invalid role.');
        }

        return $this->service->changeRole(
            $actor,
            $id,
            $roleName
        );
    }

    public function changeStatus(
        User $actor,
        int $id,
        string $status
    ): User {
        $this->checkPermission($actor);
        $this->checkTarget($actor, $id);

        if (! in_array($status, ['active', 'inactive', 'suspended'], true)) {
            abort(422, 'Invalid account status.');
        }

        return $this->service->changeStatus(
            $actor,
            $id,
            $status
        );
    }
}
