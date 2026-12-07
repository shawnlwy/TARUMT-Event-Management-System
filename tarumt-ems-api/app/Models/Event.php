<?php

namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use App\States\Event\DraftState;
use App\States\Event\ApprovedState;
use App\States\Event\PublishedState;
use App\States\Event\EventState;
use App\States\Event\PendingApprovalState;
use App\Observers\EventObserver;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;

#[ObservedBy([EventObserver::class])]
class Event extends Model
{
    protected $fillable = [
        'organizer_id', 'category_id', 'title', 'description',
        'banner_url', 'requires_registration', 'max_capacity', 'registration_deadline',
        'status', 'cancellation_reason', 'published_at'
    ];

    protected $casts = ['requires_registration' => 'boolean', 'registration_deadline' => 'datetime', 'published_at' => 'datetime'];

    public function organizer() { return $this->belongsTo(User::class, 'organizer_id'); }
    public function category() { return $this->belongsTo(EventCategory::class, 'category_id'); }
    public function schedules() { return $this->hasMany(EventSchedule::class); }
    public function approvals() { return $this->hasMany(EventApproval::class); }
    public function venueBookings() { return $this->hasMany(VenueBooking::class); }
    public function resourceAllocations() { return $this->hasMany(EventResourceAllocation::class); }
    public function registrations() { return $this->hasMany(EventRegistration::class); }
    public function feedbackForm() { return $this->hasOne(FeedbackForm::class); }
    public function state(): EventState
    {
        return match ($this->status) {
        'draft', 'revision_requested' => new DraftState($this),
        'pending_approval'            => new PendingApprovalState($this),
        'approved'                    => new ApprovedState($this),
        'published'                   => new PublishedState($this),
        default                       => new class($this) extends EventState {},
        };
    }
}
