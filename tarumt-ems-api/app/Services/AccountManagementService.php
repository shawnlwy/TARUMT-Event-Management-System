<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Contracts\AccountManagementInterface;
use App\Models\Role;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AccountManagementService implements AccountManagementInterface
{
    public function __construct(private AccountAuditService $audit) {}

    private function authorizeActor(User $actor): User
    {
        $fresh = User::with('role')->findOrFail($actor->id);
        Gate::forUser($fresh)->authorize('viewAny', User::class);

        return $fresh;
    }

    public function getUsers(
        User $actor,
        ?string $search = null,
        ?string $role = null,
        ?string $status = null,
        string $sort = 'oldest',
        array $fields = []
    ): LengthAwarePaginator {
        $this->authorizeActor($actor);
        $query = User::with('role');

        $patternFor = fn (string $value): string => '%'.str_replace(
            ['!', '%', '_'],
            ['!!', '!%', '!_'],
            mb_strtolower(trim($value))
        ).'%';

        if (trim($search ?? '') !== '') {
            $pattern = $patternFor($search);
            $query->where(function ($q) use ($pattern) {
                $q->whereRaw("LOWER(full_name) LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("LOWER(email) LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("LOWER(university_id) LIKE ? ESCAPE '!'", [$pattern]);
            });
        }

        foreach (['name' => 'full_name', 'email' => 'email', 'university_id' => 'university_id'] as $field => $column) {
            if (trim($fields[$field] ?? '') !== '') {
                $query->whereRaw("LOWER({$column}) LIKE ? ESCAPE '!'", [$patternFor($fields[$field])]);
            }
        }
        if ($role !== null && $role !== '') {
            $query->whereHas('role', function ($q) use ($role) {
                $q->where('name', $role);
            });
        }

        if ($status === 'archived') {
            $query->whereNotNull('archived_at');
        } elseif ($status !== null && $status !== '') {
            $query->whereNull('archived_at')->where('status', $status);
        }

        match ($sort) {
            'oldest' => $query->orderBy('id'),
            'newest' => $query->orderByDesc('id'),
            'name_asc' => $query->orderBy('full_name')->orderBy('id'),
            'name_desc' => $query->orderByDesc('full_name')->orderBy('id'),
            'university_id_asc' => $query->orderBy('university_id')->orderBy('id'),
            'university_id_desc' => $query->orderByDesc('university_id')->orderBy('id'),
            'role_asc', 'role_desc' => $query->orderBy(
                Role::query()->select('name')->whereColumn('roles.id', 'users.role_id'),
                $sort === 'role_asc' ? 'asc' : 'desc',
            )->orderBy('id'),
            'status_asc' => $query->orderByRaw("CASE WHEN archived_at IS NOT NULL THEN 'archived' ELSE status END ASC")->orderBy('id'),
            'status_desc' => $query->orderByRaw("CASE WHEN archived_at IS NOT NULL THEN 'archived' ELSE status END DESC")->orderBy('id'),
            default => abort(422, 'Invalid sort order.'),
        };

        return $query->paginate(15)->withQueryString();
    }

    public function getUser(
        User $actor,
        int $id
    ): User {
        $fresh = $this->authorizeActor($actor);
        $target = User::with('role')->findOrFail($id);
        Gate::forUser($fresh)->authorize('view', $target);

        return $target;
    }

    private function lockedAccounts(User $actor, int $id): array
    {
        $accounts = User::with('role')
            ->whereIn('id', [$actor->id, $id])
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        $fresh = $accounts->get($actor->id);
        abort_unless($fresh, 403, 'You do not have permission.');
        Gate::forUser($fresh)->authorize('viewAny', User::class);

        $target = $accounts->get($id);
        abort_unless($target, 404);
        Gate::forUser($fresh)->authorize('update', $target);

        return [$fresh, $target];
    }

    private function profileRules(): array
    {
        return [
            'full_name' => ['required', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:20'],
            'faculty' => ['nullable', 'in:FOCS,FCCI,FAFB,FOET,FOAS,FOBE,FSSH'],
            'role' => ['prohibited'], 'role_id' => ['prohibited'],
            'status' => ['prohibited'], 'password' => ['prohibited'],
            'archived_at' => ['prohibited'],
        ];
    }

    public function createMember(User $actor, array $data): User
    {
        return DB::transaction(function () use ($actor, $data) {
            $fresh = User::with('role')->lockForUpdate()->findOrFail($actor->id);
            Gate::forUser($fresh)->authorize('viewAny', User::class);
            if (is_string($data['email'] ?? null)) {
                $data['email'] = strtolower(trim($data['email']));
            }
            if (is_string($data['university_id'] ?? null)) {
                $data['university_id'] = strtoupper(trim($data['university_id']));
            }
            $validated = Validator::make($data, $this->profileRules() + [
                'email' => ['required', 'email', 'max:150', 'unique:users,email'],
                'university_id' => ['required', 'string', 'max:11', 'regex:/\A[A-Z0-9]+\z/', 'unique:users,university_id'],
            ])->validate();
            $user = User::create([
                'full_name' => $validated['full_name'],
                'email' => $validated['email'],
                'university_id' => $validated['university_id'],
                'phone' => $validated['phone'] ?? null,
                'faculty' => $validated['faculty'] ?? null,
                'role_id' => Role::where('name', 'member')->firstOrFail()->id,
                'status' => 'active',
                'password' => Hash::make(Str::random(64)),
            ]);
            $this->audit->record($fresh->id, $user->id, 'user_created');

            return $user->load('role');
        }, 3);
    }

    public function updateProfile(User $actor, int $id, array $data): User
    {
        return DB::transaction(function () use ($actor, $id, $data) {
            [$fresh, $user] = $this->lockedAccounts($actor, $id);
            abort_if($user->archived_at, 409, 'Restore this account first.');
            $validated = Validator::make($data, array_replace($this->profileRules(), [
                'email' => ['prohibited'], 'university_id' => ['prohibited'],
                'faculty' => ['missing'],
            ]))->validate();
            $user->fill(array_intersect_key($validated, array_flip(['full_name', 'phone'])));
            if ($user->isDirty()) {
                $user->save();
                $this->audit->record($fresh->id, $user->id, 'profile_updated');
            }

            return $user->refresh()->load('role');
        }, 3);
    }

    public function archive(User $actor, int $id): User
    {
        return DB::transaction(function () use ($actor, $id) {
            [$fresh, $user] = $this->lockedAccounts($actor, $id);
            if (! $user->archived_at) {
                $previous = $user->status;
                $user->status = 'inactive';
                $user->archived_at = now();
                $user->save();
                $user->tokens()->delete();
                $this->audit->record($fresh->id, $user->id, 'user_archived', $previous, 'archived');
            }

            return $user->refresh()->load('role');
        }, 3);
    }

    public function restore(User $actor, int $id): User
    {
        return DB::transaction(function () use ($actor, $id) {
            [$fresh, $user] = $this->lockedAccounts($actor, $id);
            if ($user->archived_at) {
                $user->archived_at = null;
                $user->status = 'inactive';
                $user->save();
                $user->tokens()->delete();
                $this->audit->record($fresh->id, $user->id, 'user_restored', 'archived', 'inactive');
            }

            return $user->refresh()->load('role');
        }, 3);
    }

    public function changeRole(
        User $actor,
        int $id,
        string $roleName
    ): User {
        return DB::transaction(function () use ($actor, $id, $roleName) {
            [$fresh, $user] = $this->lockedAccounts($actor, $id);
            abort_if($user->archived_at, 409, 'Restore this account first.');
            abort_unless(in_array($roleName, ['member', 'organizer'], true), 422, 'Invalid role.');
            $role = Role::where('name', $roleName)->firstOrFail();

            if ($user->role_id !== $role->id) {
                $previous = $user->role?->name;
                $user->role_id = $role->id;
                $user->save();
                $user->tokens()->delete();
                $this->audit->record($fresh->id, $user->id, 'role_changed', $previous, $roleName);
            }

            return $user->refresh()->load('role');
        }, 3);
    }

    public function changeStatus(
        User $actor,
        int $id,
        string $status
    ): User {
        return DB::transaction(function () use ($actor, $id, $status) {
            [$fresh, $user] = $this->lockedAccounts($actor, $id);
            abort_if($user->archived_at, 409, 'Restore this account first.');
            abort_unless(in_array($status, ['active', 'inactive', 'suspended'], true), 422, 'Invalid account status.');

            if ($user->status !== $status) {
                $previous = $user->status;
                $user->status = $status;
                $user->save();
                $user->tokens()->delete();
                $this->audit->record($fresh->id, $user->id, 'status_changed', $previous, $status);
            }

            return $user->refresh()->load('role');
        }, 3);
    }
}
