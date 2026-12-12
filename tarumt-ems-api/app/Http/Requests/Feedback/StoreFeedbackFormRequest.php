<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Validates and sanitizes requests for creating a feedback form.
 */

namespace App\Http\Requests\Feedback;

use Illuminate\Foundation\Http\FormRequest;

class StoreFeedbackFormRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'title' => is_string($this->title) ? trim(strip_tags($this->title)) : $this->title,
            'description' => is_string($this->description) ? trim(strip_tags($this->description)) : $this->description,
        ]);
    }

    public function rules(): array
    {
        return [
            'event_id' => ['required', 'integer', 'exists:events,id', 'unique:feedback_forms,event_id'],
            'title' => ['required', 'string', 'min:3', 'max:200'],
            'description' => ['nullable', 'string', 'max:2000'],
            'is_open' => ['sometimes', 'boolean'],
            'closes_at' => ['nullable', 'date'],
        ];
    }
}
