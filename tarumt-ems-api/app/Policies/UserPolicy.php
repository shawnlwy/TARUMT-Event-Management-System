<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Policies;

use App\Models\User;
use Illuminate\Auth\Access\Response;

class UserPolicy
{
    public function viewAny(User $actor): Response
    {
        if ($actor->status !== 'active') {
            return Response::deny('Your account is not active.');
        }

        return $actor->hasRole('admin')
            ? Response::allow()
            : Response::deny('You do not have permission.');
    }

    public function view(User $actor, User $target): Response
    {
        return $this->viewAny($actor);
    }

    public function update(User $actor, User $target): Response
    {
        $access = $this->viewAny($actor);

        if ($access->denied()) {
            return $access;
        }

        if ($actor->id === $target->id) {
            return Response::deny('You cannot perform this action on your own account.');
        }

        if ($target->hasRole('admin')) {
            return Response::deny('Administrator accounts cannot be modified here.');
        }

        return Response::allow();
    }
}
