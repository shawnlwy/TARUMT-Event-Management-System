<?php

namespace App\Models;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class EventRegistration extends Model
{
    use HasFactory;

    protected $fillable = [
        'event_id', 'user_id', 'qr_token', 'status',
        'waitlist_position', 'registered_at', 'cancelled_at'
    ];
    protected $casts = ['registered_at' => 'datetime', 'cancelled_at' => 'datetime'];

    public function event() { return $this->belongsTo(Event::class); }
    public function user() { return $this->belongsTo(User::class); }
    public function attendanceLogs() { return $this->hasMany(AttendanceLog::class, 'registration_id'); }
}