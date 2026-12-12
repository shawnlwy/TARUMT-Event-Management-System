<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Venue extends Model
{
    protected $primaryKey = 'venue_id';

    protected $appends = ['venue_code'];

    protected $fillable = [
        'venue_name', 'venue_type', 'parent_venue_id', 'has_children',
        'capacity', 'floor', 'description', 'is_bookable', 'status',
    ];

    protected $casts = [
        'has_children' => 'boolean',
        'is_bookable' => 'boolean',
        'capacity' => 'integer',
    ];

    public function getVenueCodeAttribute(): string
    {
        return sprintf('VN%03d', $this->venue_id);
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_venue_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_venue_id');
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(VenueBooking::class, 'venue_id');
    }
}
