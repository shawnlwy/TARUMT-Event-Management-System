<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Event extends Model
{
    protected $fillable = [
        'organizer_id', 'category_id', 'title', 'description',
        'banner_url', 'max_capacity', 'registration_deadline',
        'status', 'cancellation_reason', 'published_at',
    ];

    protected $casts = ['registration_deadline' => 'datetime', 'published_at' => 'datetime'];

    public function organizer()
    {
        return $this->belongsTo(User::class, 'organizer_id');
    }

    public function category()
    {
        return $this->belongsTo(EventCategory::class, 'category_id');
    }

    public function schedules()
    {
        return $this->hasMany(EventSchedule::class);
    }

    public function approvals()
    {
        return $this->hasMany(EventApproval::class);
    }

    public function venueBookings()
    {
        return $this->hasMany(VenueBooking::class);
    }

    public function resourceAllocations()
    {
        return $this->hasMany(EventResourceAllocation::class);
    }

    public function registrations()
    {
        return $this->hasMany(EventRegistration::class);
    }

    public function feedbackForm()
    {
        return $this->hasOne(FeedbackForm::class);
    }
}
