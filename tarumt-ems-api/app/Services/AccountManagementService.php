<?php

namespace App\Services;

use App\Contracts\AccountManagementInterface;
use App\Models\Role;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

class AccountManagementService implements AccountManagementInterface
{
    public function getUsers(
        User $actor,
        ?string $search = null,
        ?string $role = null,
        ?string $status = null
    ): LengthAwarePaginator {
        $query = User::with('role');

        $search = trim($search ?? '');

        if ($search !== '') {
            $pattern = '%'.str_replace(
                ['!', '%', '_'],
                ['!!', '!%', '!_'],
                mb_strtolower($search)
            ).'%';

            $query->where(function ($q) use ($pattern) {
                $q->whereRaw("LOWER(full_name) LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("LOWER(email) LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("LOWER(university_id) LIKE ? ESCAPE '!'", [$pattern]);
            });
        }

        if ($role !== null && $role !== '') {
            $query->whereHas('role', function ($q) use ($role) {
                $q->where('name', $role);
            });
        }

        if ($status !== null && $status !== '') {
            $query->where('status', $status);
        }

        return $query->orderBy('id')->paginate(15)->withQueryString();
    }

    public function getUser(
        User $actor,
        int $id
    ): User {
        return User::with('role')->findOrFail($id);
    }

    public function changeRole(
        User $actor,
        int $id,
        string $roleName
    ): User {
        return DB::transaction(function () use ($id, $roleName) {
            $user = User::findOrFail($id);

            $role = Role::where('name', $roleName)
                ->firstOrFail();

            if ($user->role_id !== $role->id) {
                $user->role_id = $role->id;
                $user->save();

                $user->tokens()->delete();
            }

            return $user->refresh()->load('role');
        });
    }

    public function changeStatus(
        User $actor,
        int $id,
        string $status
    ): User {
        return DB::transaction(function () use ($id, $status) {
            $user = User::findOrFail($id);

            if ($user->status !== $status) {
                $user->status = $status;
                $user->save();

                $user->tokens()->delete();
            }

            return $user->refresh()->load('role');
        });
    }
}
