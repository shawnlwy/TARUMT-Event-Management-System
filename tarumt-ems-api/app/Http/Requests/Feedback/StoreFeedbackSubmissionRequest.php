<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Validates and sanitizes participant feedback submissions and per-question answers.
 */

namespace App\Http\Requests\Feedback;

use Illuminate\Foundation\Http\FormRequest;

class StoreFeedbackSubmissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $sanitized = [];

        if (is_string($this->comments)) {
            $sanitized['comments'] = trim(strip_tags($this->comments));
        }

        if (is_array($this->answers)) {
            $sanitized['answers'] = array_map(function ($answer) {
                if (is_array($answer) && isset($answer['answer_text']) && is_string($answer['answer_text'])) {
                    $answer['answer_text'] = trim(strip_tags($answer['answer_text']));
                }
                return $answer;
            }, $this->answers);
        }

        if (!empty($sanitized)) {
            $this->merge($sanitized);
        }
    }

    public function rules(): array
    {
        return [
            'overall_rating' => ['required', 'integer', 'min:1', 'max:5'],
            'comments' => ['nullable', 'string', 'max:2000'],
            'is_anonymous' => ['sometimes', 'boolean'],
            'answers' => ['nullable', 'array'],
            'answers.*.question_id' => ['required', 'integer', 'distinct'],
            'answers.*.rating_value' => ['nullable', 'integer', 'min:1', 'max:5'],
            'answers.*.answer_text' => ['nullable', 'string', 'max:1500'],
        ];
    }
}
