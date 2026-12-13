<?php

namespace App\Http\Requests;

use Carbon\Carbon;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreEventRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $submitNow = $this->boolean('submit_now');

        return [
            'category_id'             => ($submitNow ? 'required' : 'nullable') . '|exists:event_categories,id',
            'series_id'               => 'nullable|exists:event_series,id',
            'new_series_name'         => 'nullable|string|max:150|unique:event_series,name',
            'new_series_description'  => 'nullable|string|max:1000',
            'edition_label'           => 'nullable|string|max:50',
            'title'                   => ($submitNow ? 'required' : 'nullable') . '|string|max:200',
            'description'             => $submitNow ? 'required|string|min:20' : 'nullable|string',
            'banner_url'              => 'nullable|url|max:255',
            'requires_registration'   => 'sometimes|boolean',
            'requires_venue'          => 'sometimes|boolean',
            'max_capacity'            => 'nullable|integer|min:1|max:5000',
            'registration_deadline'   => 'nullable|date|after:now',
            'submit_now'              => 'sometimes|boolean',
            'schedules'               => $submitNow ? 'required|array|min:1' : 'nullable|array',
            'schedules.*.session_title'         => ($submitNow ? 'required' : 'nullable') . '|string|max:150',
            'schedules.*.start_datetime'        => $submitNow ? 'required|date|after:now' : 'nullable|date',
            'schedules.*.end_datetime'          => $submitNow ? 'required|date|after:schedules.*.start_datetime' : 'nullable|date',
            'setup_start_datetime'    => 'nullable|date',
            'teardown_end_datetime'   => 'nullable|date',
            'schedules.*.notes'                 => 'nullable|string|max:500',
            'previous_event_id'       => 'nullable|exists:events,id',
            'previous_edition_label'  => 'nullable|string|max:50',
            'banner_images'           => 'sometimes|nullable|array|max:10',
            'banner_images.*.data'    => 'required|string',
            'banner_images.*.caption' => 'nullable|string|max:255',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            if ($deadline = $this->input('registration_deadline')) {
                $dt = Carbon::parse($deadline);
                if ($dt->minute % 30 !== 0 || $dt->second !== 0) {
                    $validator->errors()->add('registration_deadline', 'Time must be on a 30-minute interval (e.g., :00 or :30).');
                }
            }

            foreach ($this->input('schedules', []) as $i => $s) {
                $start    = $s['start_datetime'] ?? null;
                $end      = $s['end_datetime'] ?? null;

                foreach ([
                    'start_datetime' => $start,
                    'end_datetime'   => $end,
                ] as $field => $val) {
                    if ($val) {
                        $dt = Carbon::parse($val);
                        if ($dt->minute % 30 !== 0 || $dt->second !== 0) {
                            $validator->errors()->add("schedules.{$i}.{$field}", 'Time must be on a 30-minute interval (e.g., :00 or :30).');
                        }
                    }
                }

                if ($start && $end && strtotime($end) <= strtotime($start)) {
                    $validator->errors()->add("schedules.{$i}.end_datetime", 'Each session end time must be after its start time.');
                }
            }

            // Setup and teardown apply to the whole event: one value each, checked against all sessions.
            $setup    = $this->input('setup_start_datetime');
            $teardown = $this->input('teardown_end_datetime');
            foreach (['setup_start_datetime' => $setup, 'teardown_end_datetime' => $teardown] as $field => $val) {
                if ($val && Carbon::parse($val)->minute % 30 !== 0) {
                    $validator->errors()->add($field, 'Time must be on a 30-minute interval (e.g., :00 or :30).');
                }
            }
            $starts = collect($this->input('schedules', []))->pluck('start_datetime')->filter()->map(fn ($v) => strtotime($v));
            $ends   = collect($this->input('schedules', []))->pluck('end_datetime')->filter()->map(fn ($v) => strtotime($v));
            if ($setup && $starts->isNotEmpty() && strtotime($setup) > $starts->min()) {
                $validator->errors()->add('setup_start_datetime', 'Setup start must be before or equal to the first session start.');
            }
            if ($teardown && $ends->isNotEmpty() && strtotime($teardown) < $ends->max()) {
                $validator->errors()->add('teardown_end_datetime', 'Teardown end must be after or equal to the last session end.');
            }

            if (!$this->boolean('submit_now') && !$this->hasAnyMeaningfulInput()) {
                $validator->errors()->add('title', 'Please fill in at least one field before saving as draft.');
            }
        });
    }

    protected function hasAnyMeaningfulInput(): bool
    {
        foreach (['title', 'description', 'category_id', 'banner_url', 'edition_label', 'new_series_name', 'series_id', 'setup_start_datetime', 'teardown_end_datetime'] as $field) {
            $val = $this->input($field);
            if ($val !== null && $val !== '') {
                return true;
            }
        }

        if (!empty($this->input('banner_images'))) {
            return true;
        }

        foreach ($this->input('schedules', []) as $s) {
            foreach (['session_title', 'start_datetime', 'end_datetime', 'notes'] as $k) {
                if (!empty($s[$k])) {
                    return true;
                }
            }
        }

        return false;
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
