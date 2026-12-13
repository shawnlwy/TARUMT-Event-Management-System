<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Models;
use Illuminate\Database\Eloquent\Model;

class EventSchedule extends Model
{
    protected $fillable = [
        'event_id',
        'session_title',
        'setup_start_datetime',
        'start_datetime',
        'end_datetime',
        'teardown_end_datetime',
        'notes',
    ];
    protected $casts = [
        'setup_start_datetime'  => 'datetime',
        'start_datetime'        => 'datetime',
        'end_datetime'          => 'datetime',
        'teardown_end_datetime' => 'datetime',
    ];
    protected static function booted(): void
    {
        static::creating(function (EventSchedule $schedule): void {
            $schedule->setup_start_datetime ??= $schedule->start_datetime;
            $schedule->teardown_end_datetime ??= $schedule->end_datetime;
        });
    }

    public function event() { return $this->belongsTo(Event::class); }
    public function attendanceLogs() { return $this->hasMany(AttendanceLog::class, 'schedule_id'); }

    public function bookingStart()
    {
        return $this->setup_start_datetime ?? $this->start_datetime;
    }

    public function bookingEnd()
    {
        return $this->teardown_end_datetime ?? $this->end_datetime;
    }
}
