<?php

/**
 * Author: Liew Je Yi
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Eloquent model for event feedback forms, deadlines, and post-event reflection notes.
 */

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class FeedbackForm extends Model
{
    protected $fillable = ['event_id', 'title', 'description', 'is_open', 'closes_at', 'reflection_notes'];
    protected $casts = ['is_open' => 'boolean', 'closes_at' => 'datetime'];

    public function event()
    {
        return $this->belongsTo(Event::class);
    }

    public function questions()
    {
        return $this->hasMany(FeedbackQuestion::class, 'form_id')->orderBy('display_order');
    }

    public function submissions()
    {
        return $this->hasMany(FeedbackSubmission::class, 'form_id');
    }
}
