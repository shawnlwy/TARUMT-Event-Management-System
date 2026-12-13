<?php

/**
 * Author: LIM WEI YANG
 * Module: Module 3 - Venue & Floorplan Management
 */

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VenueFloorPlan extends Model
{
    protected $primaryKey = 'venue_id';

    public $incrementing = false;

    protected $fillable = ['venue_id', 'layout', 'preview_png', 'width', 'height'];

    protected $casts = ['layout' => 'array', 'width' => 'integer', 'height' => 'integer'];
}
