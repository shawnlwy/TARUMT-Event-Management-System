<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One staff member's application to help run one event (Module 4).
 * pending → approved | rejected; the applicant may withdraw, the organizer
 * may revoke an approval.
 */
class EventStaff extends Model
{
    protected $table = 'event_staff';

    protected $fillable = ['event_id', 'user_id', 'status', 'message', 'decided_by', 'decided_at'];

    protected $casts = ['decided_at' => 'datetime'];

    public function event() { return $this->belongsTo(Event::class); }
    public function user() { return $this->belongsTo(User::class); }
    public function decider() { return $this->belongsTo(User::class, 'decided_by'); }
}
