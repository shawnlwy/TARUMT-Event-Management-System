<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates check-in input server-side instead of trusting the client, which
 * also means a caller can never smuggle an unexpected field (e.g. a
 * `check_in_method` of something other than qr_scan/manual, or a crafted
 * `checked_in_by`) into the request.
 */
class CheckInRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Real authorization (is this user allowed to check people into this
        // event?) happens in AttendanceController via AttendancePolicy, once
        // we know which Event the route refers to.
        return true;
    }

    public function rules(): array
    {
        return [
            'method' => ['required', 'in:qr_scan,manual'],
            'qr_token' => ['required_if:method,qr_scan', 'string', 'size:64'],
            'registration_id' => ['required_if:method,manual', 'integer', 'exists:event_registrations,id'],
            'schedule_id' => ['nullable', 'integer', 'exists:event_schedules,id'],
        ];
    }
}
