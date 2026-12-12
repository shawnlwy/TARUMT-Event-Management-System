<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.9 Reminders & Event Analytics
 * Purpose:  Entity: one reminder due/sent, so no reminder is sent twice.
 */

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One upcoming-event reminder: who, which session, which window (24 h or
 * 1 h before), and whether it went out. See SendEventReminders.
 */
class EventReminderLog extends Model
{
    public const MAX_ATTEMPTS = 3;

    protected $fillable = [
        'registration_id', 'schedule_id', 'starts_at', 'hours_before',
        'status', 'attempts', 'next_attempt_at', 'sent_at',
    ];

    protected $casts = [
        'starts_at' => 'datetime',
        'next_attempt_at' => 'datetime',
        'sent_at' => 'datetime',
    ];

    public function registration() { return $this->belongsTo(EventRegistration::class); }
    public function schedule() { return $this->belongsTo(EventSchedule::class); }
}
