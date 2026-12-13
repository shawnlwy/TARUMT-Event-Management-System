<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EventSeries extends Model
{
    protected $fillable = ['owner_id', 'name', 'description', 'status'];

    public function owner()
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function events()
    {
        return $this->hasMany(Event::class, 'series_id');
    }

    public function coOrganizers()
    {
        return $this->belongsToMany(User::class, 'event_series_co_organizers', 'series_id', 'user_id')
                    ->withTimestamps();
    }

    public function isApproved(): bool
    {
        return $this->status === 'approved';
    }

    /**
     * Series Owner or Admin: can grant/revoke access and transfer ownership.
     */
    public function isControlledBy(User $user): bool
    {
        return $user->id === $this->owner_id || $user->role?->name === 'admin';
    }

    /**
     * Series Owner or an authorized Co-Organizer: can create a new edition under this series.
     */
    public function canCreateEditionBy(User $user): bool
    {
        if ($user->id === $this->owner_id) {
            return true;
        }

        return $user->role?->name === 'organizer'
            && $this->coOrganizers()->where('user_id', $user->id)->exists();
    }
}