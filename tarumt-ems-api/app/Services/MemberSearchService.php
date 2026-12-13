<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

namespace App\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Collection;

class MemberSearchService
{
    public function findForWalkIn(string $universityId): Collection
    {
        return User::query()
            ->where('university_id', $universityId)
            ->where('status', 'active')
            ->whereHas('role', fn ($query) => $query->whereIn('name', ['member', 'organizer']))
            ->get(['id', 'university_id', 'full_name', 'faculty']);
    }

    public function search(string $keyword): Collection
    {
        $keyword = str_replace(
            ['!', '%', '_'],
            ['!!', '!%', '!_'],
            $keyword
        );

        $pattern = '%'.$keyword.'%';

        return User::query()
            ->where('status', 'active')
            ->whereHas('role', function ($query) {
                $query->where('name', 'member');
            })
            ->where(function ($query) use ($pattern) {
                $query->whereRaw(
                    "full_name LIKE ? ESCAPE '!'",
                    [$pattern]
                )->orWhereRaw(
                    "university_id LIKE ? ESCAPE '!'",
                    [$pattern]
                );
            })
            ->select([
                'id',
                'university_id',
                'full_name',
            ])
            ->orderBy('full_name')
            ->limit(20)
            ->get();
    }
}
