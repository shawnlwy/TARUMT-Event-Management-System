<?php

/**
 * Author: Liew Je Yi
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Eloquent model for per-question rating, multiple-choice, and open-ended feedback answers.
 */

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class FeedbackAnswer extends Model
{
    public $timestamps = false;

    protected $fillable = ['submission_id', 'question_id', 'rating_value', 'answer_text'];

    public function submission()
    {
        return $this->belongsTo(FeedbackSubmission::class, 'submission_id');
    }

    public function question()
    {
        return $this->belongsTo(FeedbackQuestion::class, 'question_id');
    }
}
