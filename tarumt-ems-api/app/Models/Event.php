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
        'organizer_id', 'series_id', 'category_id', 'title', 'edition_label', 'description',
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
    public function series() { return $this->belongsTo(EventSeries::class, 'series_id'); }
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

/**
 * Who can edit, check, or manage this specific event edition:
 * 1. The organizer who owns this edition (co-organizer or owner)
 * 2. The parent Series Owner (retains full oversight across all editions)
 * 3. System Admin
 */
    public function canBeManagedBy(User $user): bool
    {
        if ($user->id === $this->organizer_id || $user->role?->name === 'admin') {
            return true;
        }

        return $this->series !== null && $user->id === $this->series->owner_id;
    }
}
