<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Validates and sanitizes requests for creating or updating a feedback question.
 */

namespace App\Http\Requests\Feedback;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreFeedbackQuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $sanitized = [];

        if (is_string($this->question_text)) {
            $sanitized['question_text'] = trim(strip_tags($this->question_text));
        }

        if (is_array($this->options_json)) {
            $sanitized['options_json'] = array_values(array_filter(
                array_map(fn ($opt) => is_string($opt) ? trim(strip_tags($opt)) : '', $this->options_json),
                fn ($opt) => $opt !== ''
            ));
        }

        if (!empty($sanitized)) {
            $this->merge($sanitized);
        }
    }

    public function rules(): array
    {
        return [
            'target_type' => ['sometimes', Rule::in(['event', 'organizer'])],
            'question_text' => ['required', 'string', 'min:3', 'max:500'],
            'question_type' => ['required', Rule::in(['rating', 'text', 'multiple_choice'])],
            'options_json' => [
                'nullable',
                'array',
                'min:2',
                'max:10',
                Rule::requiredIf(fn () => $this->input('question_type') === 'multiple_choice'),
            ],
            'options_json.*' => ['required_with:options_json', 'string', 'max:120'],
            'is_required' => ['sometimes', 'boolean'],
            'display_order' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
