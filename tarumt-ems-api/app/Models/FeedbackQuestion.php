<?php

/**
 * Author: Liew Je Yi
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Eloquent model for customizable Event Feedback and Admin-managed Organizer Evaluation questions.
 */

namespace App\Models;
use Illuminate\Database\Eloquent\Model;

class FeedbackQuestion extends Model
{
    public $timestamps = false;
    protected $fillable = ['form_id', 'target_type', 'question_text', 'question_type', 'options_json', 'is_required', 'display_order'];
    protected $casts = ['options_json' => 'array', 'is_required' => 'boolean'];

    public function form() { return $this->belongsTo(FeedbackForm::class, 'form_id'); }
    public function answers() { return $this->hasMany(FeedbackAnswer::class, 'question_id'); }
}