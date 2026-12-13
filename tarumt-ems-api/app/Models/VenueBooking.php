<?php

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\Models;

use App\States\VenueBooking\ApprovedVenueBookingState;
use App\States\VenueBooking\PendingVenueBookingState;
use App\States\VenueBooking\VenueBookingState;
use Illuminate\Database\Eloquent\Model;

class VenueBooking extends Model
{
    protected $fillable = [
        'event_id', 'venue_id', 'requested_by', 'approved_by',
        'start_datetime', 'end_datetime', 'status', 'remarks'
    ];
    protected $casts = ['start_datetime' => 'datetime', 'end_datetime' => 'datetime'];

    public function event() { return $this->belongsTo(Event::class); }
    public function venue() { return $this->belongsTo(Venue::class, 'venue_id', 'venue_id'); }
    public function requester() { return $this->belongsTo(User::class, 'requested_by'); }
    public function approver() { return $this->belongsTo(User::class, 'approved_by'); }

    public function state(): VenueBookingState
    {
        return match ($this->status) {
            'pending'  => new PendingVenueBookingState($this),
            'approved' => new ApprovedVenueBookingState($this),
            default    => new class($this) extends VenueBookingState {},
        };
    }
}
