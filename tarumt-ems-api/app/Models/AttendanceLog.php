<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 *           2.7 Attendance Tracking & Event Staff
 *           2.8 Attendance Report Generation
 * Purpose:  Entity: one check-in for one session; minutesLate() works out late arrivals.
 * Note:     Model skeleton came from the team's initial schema setup; Module 4 logic by Wee Jun Ze.
 */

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
     *
     * A check-in recorded after the session ended is the organiser
     * correcting the record (someone whose phone died at the door), so its
     * time says when the record was fixed, not when the person arrived: it
     * is never counted as late.
     */
    public function minutesLate(): ?int
    {
        $start = $this->schedule?->start_datetime;
        if (! $start || ! $this->checked_in_at) {
            return null;
        }

        $end = $this->schedule->end_datetime;
        if ($end && $this->checked_in_at->gt($end)) {
            return null;
        }

        $late = (int) floor($start->diffInMinutes($this->checked_in_at, false));

        return $late > config('attendance.late_after_minutes') ? $late : null;
    }
}