<?php

/**
 * Author: Liew Je Yi
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Eloquent model for participant event feedback and staff organizer evaluation submissions.
 */

namespace App\Models;
use Illuminate\Database\Eloquent\Model;

class FeedbackSubmission extends Model
{
    public $timestamps = false;
    protected $fillable = ['form_id', 'user_id', 'evaluation_type', 'is_anonymous', 'overall_rating', 'comments', 'submitted_at', 'updated_at'];
    protected $casts = ['is_anonymous' => 'boolean', 'submitted_at' => 'datetime', 'updated_at' => 'datetime'];

    public function form() { return $this->belongsTo(FeedbackForm::class, 'form_id'); }
    public function user() { return $this->belongsTo(User::class); }
    public function answers() { return $this->hasMany(FeedbackAnswer::class, 'submission_id'); }
}