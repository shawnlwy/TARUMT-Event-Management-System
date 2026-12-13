<?php

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VenueStatusChange extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = [
        'venue_id', 'venue_booking_id', 'actor_id', 'actor_name',
        'previous_status', 'new_status', 'remarks',
    ];

    public static function record(Venue|VenueBooking $record, string $newStatus, ?string $remarks = null, ?User $actor = null): void
    {
        if ($record->status === $newStatus) {
            return;
        }

        $actor ??= auth()->user();

        static::create([
            $record instanceof Venue ? 'venue_id' : 'venue_booking_id' => $record->getKey(),
            'actor_id' => $actor?->getAuthIdentifier(),
            'actor_name' => $actor?->full_name,
            'previous_status' => $record->status,
            'new_status' => $newStatus,
            'remarks' => $remarks,
        ]);
    }
}
