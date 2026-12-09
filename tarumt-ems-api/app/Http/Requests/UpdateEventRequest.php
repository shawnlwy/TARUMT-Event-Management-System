<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateEventRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'category_id'                => 'required|exists:event_categories,id',
            'title'                      => 'required|string|max:200',
            'description'                => 'required|string|min:20',
            'banner_url'                 => 'nullable|url|max:255',
            'requires_registration'      => 'sometimes|boolean',
            'max_capacity'               => 'nullable|integer|min:1|max:5000',
            'registration_deadline'      => 'nullable|date|after:now',
            'submit_now'                 => 'sometimes|boolean',
            'schedules'                  => 'required|array|min:1',
            'schedules.*.session_title'  => 'required|string|max:150',
            'schedules.*.setup_start_datetime'  => 'nullable|date|before_or_equal:schedules.*.start_datetime',
            'schedules.*.start_datetime'        => 'required|date|after:now',
            'schedules.*.end_datetime'          => 'required|date|after:schedules.*.start_datetime',
            'schedules.*.teardown_end_datetime' => 'nullable|date|after_or_equal:schedules.*.end_datetime',
            'schedules.*.notes'          => 'nullable|string|max:500',
            'edition_label'              => 'sometimes|nullable|string|max:50',
        ];
    }
}