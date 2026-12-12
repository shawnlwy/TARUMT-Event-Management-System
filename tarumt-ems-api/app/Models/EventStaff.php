<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.7 Attendance Tracking & Event Staff
 * Purpose:  Entity: a member's application to help run an event.
 */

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
