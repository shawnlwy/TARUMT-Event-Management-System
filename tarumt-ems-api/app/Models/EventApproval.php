<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EventApproval extends Model
{
    public $timestamps = false;

    protected $fillable = ['event_id', 'admin_id', 'decision', 'remarks', 'decided_at'];

    protected $casts = ['decided_at' => 'datetime'];

    public function event()
    {
        return $this->belongsTo(Event::class);
    }

    public function admin()
    {
        return $this->belongsTo(User::class, 'admin_id');
    }
}
