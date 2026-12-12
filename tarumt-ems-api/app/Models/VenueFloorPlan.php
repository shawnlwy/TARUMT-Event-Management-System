<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VenueFloorPlan extends Model
{
    protected $primaryKey = 'venue_id';

    public $incrementing = false;

    protected $fillable = ['venue_id', 'layout', 'preview_png', 'no_of_seats', 'width', 'height'];

    protected $casts = ['layout' => 'array', 'no_of_seats' => 'integer', 'width' => 'integer', 'height' => 'integer'];
}
