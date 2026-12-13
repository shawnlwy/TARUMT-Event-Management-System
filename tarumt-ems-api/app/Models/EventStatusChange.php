<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EventStatusChange extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = [
        'event_id', 'event_title', 'actor_id', 'actor_name', 'previous_status', 'new_status', 'remarks',
    ];
}
