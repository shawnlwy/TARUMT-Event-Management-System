<?php

namespace App\Models;
use Illuminate\Database\Eloquent\Model;

class EventSchedule extends Model
{
    protected $fillable = ['event_id', 'session_title', 'start_datetime', 'end_datetime', 'notes'];
    protected $casts = ['start_datetime' => 'datetime', 'end_datetime' => 'datetime'];

    public function event() { return $this->belongsTo(Event::class); }
    public function attendanceLogs() { return $this->hasMany(AttendanceLog::class, 'schedule_id'); }
}

// app/Models/EventApproval.php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;

class EventApproval extends Model
{
    public $timestamps = false;
    protected $fillable = ['event_id', 'admin_id', 'decision', 'remarks', 'decided_at'];
    protected $casts = ['decided_at' => 'datetime'];

    public function event() { return $this->belongsTo(Event::class); }
    public function admin() { return $this->belongsTo(User::class, 'admin_id'); }
}