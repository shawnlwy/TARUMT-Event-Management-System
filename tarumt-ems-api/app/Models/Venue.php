<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Venue extends Model
{
    protected $fillable = ['name', 'block_location', 'capacity', 'facilities_notes', 'status'];

    public function bookings()
    {
        return $this->hasMany(VenueBooking::class);
    }
}
