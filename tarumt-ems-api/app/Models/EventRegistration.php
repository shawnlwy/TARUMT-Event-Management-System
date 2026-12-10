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

    // The QR token admits its holder at the door, so it is never serialised
    // unless an endpoint deliberately shows it to the ticket's owner
    // (makeVisible). Hidden here rather than per endpoint, so a new list or
    // a nested `registration` in some other response can't leak it.
    protected $hidden = ['qr_token'];

    public function event() { return $this->belongsTo(Event::class); }
    public function user() { return $this->belongsTo(User::class); }
    public function attendanceLogs() { return $this->hasMany(AttendanceLog::class, 'registration_id'); }
}