<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VenueBooking extends Model
{
    protected $fillable = [
        'event_id', 'venue_id', 'requested_by', 'approved_by',
        'start_datetime', 'end_datetime', 'status', 'remarks',
    ];

    protected $casts = ['start_datetime' => 'datetime', 'end_datetime' => 'datetime'];

    public function event()
    {
        return $this->belongsTo(Event::class);
    }

    public function venue()
    {
        return $this->belongsTo(Venue::class);
    }

    public function requester()
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function approver()
    {
        return $this->belongsTo(User::class, 'approved_by');
    }
}
