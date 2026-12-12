<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EventResourceAllocation extends Model
{
    protected $fillable = [
        'event_id', 'resource_id', 'quantity_requested',
        'quantity_approved', 'start_datetime', 'end_datetime', 'status',
    ];

    protected $casts = ['start_datetime' => 'datetime', 'end_datetime' => 'datetime'];

    public function event()
    {
        return $this->belongsTo(Event::class);
    }

    public function resource()
    {
        return $this->belongsTo(Resource::class);
    }
}
