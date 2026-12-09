<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreEventRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'category_id'                => 'required|exists:event_categories,id',
            'series_id'                  => 'nullable|exists:event_series,id',
            'new_series_name'            => 'nullable|string|max:150|unique:event_series,name',
            'new_series_description'     => 'nullable|string|max:1000',
            'edition_label'              => 'nullable|string|max:50',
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
            'previous_event_id'      => 'nullable|exists:events,id',
            'previous_edition_label' => 'nullable|string|max:50',
        ];
    }

    public function messages(): array
    {
        return [
            'description.min'                => 'Description must be at least 20 characters for Admin review.',
            'schedules.required'             => 'Please add at least one session schedule.',
            'schedules.*.end_datetime.after' => 'Each session end time must be after its start time.',
        ];
    }
}