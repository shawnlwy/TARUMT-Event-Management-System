<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Validates and sanitizes requests for updating a feedback form.
 */

namespace App\Http\Requests\Feedback;

use Illuminate\Foundation\Http\FormRequest;

class UpdateFeedbackFormRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $sanitized = [];
        if ($this->has('title') && is_string($this->title)) {
            $sanitized['title'] = trim(strip_tags($this->title));
        }
        if ($this->has('description') && is_string($this->description)) {
            $sanitized['description'] = trim(strip_tags($this->description));
        }
        if (!empty($sanitized)) {
            $this->merge($sanitized);
        }
    }

    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'required', 'string', 'min:3', 'max:200'],
            'description' => ['nullable', 'string', 'max:2000'],
            'is_open' => ['sometimes', 'boolean'],
            'closes_at' => ['nullable', 'date'],
        ];
    }
}
