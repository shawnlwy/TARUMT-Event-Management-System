<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Models\AccountAuditLog;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class AccountAuditService
{
    public const SORT_COLUMNS = ['created_at', 'actor', 'target', 'action', 'old_value', 'new_value'];

    public function getLogs(
        User $actor,
        ?string $action = null,
        string $sort = 'created_at',
        string $direction = 'desc',
    ): LengthAwarePaginator
    {
        $fresh = User::with('role')->findOrFail($actor->id);
        Gate::forUser($fresh)->authorize('viewAny', User::class);

        $column = match ($sort) {
            'actor' => User::query()->select('full_name')->whereColumn('users.id', 'account_audit_logs.actor_id'),
            'target' => User::query()->select('full_name')->whereColumn('users.id', 'account_audit_logs.target_user_id'),
            'action', 'old_value', 'new_value' => $sort,
            default => 'created_at',
        };

        return AccountAuditLog::query()
            ->select(['id', 'actor_id', 'target_user_id', 'action', 'old_value', 'new_value', 'created_at'])
            ->with(['actor:id,full_name', 'target:id,full_name'])
            ->whereIn('action', ['role_changed', 'status_changed', 'password_changed', 'password_reset', 'user_created', 'profile_updated', 'user_archived', 'user_restored'])
            ->when($action, fn ($query) => $query->where('action', $action))
            ->orderBy($column, $direction)
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();
    }

    public function record(int $actorId, int $targetId, string $action, ?string $before = null, ?string $after = null): void
    {
        DB::table('account_audit_logs')->insert([
            'actor_id' => $actorId,
            'target_user_id' => $targetId,
            'action' => $action,
            'old_value' => $before,
            'new_value' => $after,
            'created_at' => now(),
        ]);
    }
}
