<?php

namespace App\Models;
use Illuminate\Database\Eloquent\Model;

class AttendanceLog extends Model
{
    public $timestamps = false;
    protected $fillable = ['registration_id', 'schedule_id', 'checked_in_by', 'check_in_method', 'checked_in_at'];
    protected $casts = ['checked_in_at' => 'datetime'];

    public function registration() { return $this->belongsTo(EventRegistration::class, 'registration_id'); }
    public function schedule() { return $this->belongsTo(EventSchedule::class, 'schedule_id'); }
    public function scanner() { return $this->belongsTo(User::class, 'checked_in_by'); }

    /**
     * Whole minutes after the session started, when that is past the grace
     * period in config('attendance.late_after_minutes'); otherwise null.
     * Worked out from the times already stored, so nothing new is saved.
     */
    public function minutesLate(): ?int
    {
        $start = $this->schedule?->start_datetime;
        if (! $start || ! $this->checked_in_at) {
            return null;
        }

        $late = (int) floor($start->diffInMinutes($this->checked_in_at, false));

        return $late > config('attendance.late_after_minutes') ? $late : null;
    }
}