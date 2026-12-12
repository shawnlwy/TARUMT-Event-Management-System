<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EventSchedule extends Model
{
    protected $fillable = ['event_id', 'session_title', 'start_datetime', 'end_datetime', 'notes'];

    protected $casts = ['start_datetime' => 'datetime', 'end_datetime' => 'datetime'];

    public function event()
    {
        return $this->belongsTo(Event::class);
    }

    public function attendanceLogs()
    {
        return $this->hasMany(AttendanceLog::class, 'schedule_id');
    }
}
