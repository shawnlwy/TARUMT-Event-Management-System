<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 * Purpose:  Validates a check-in request: method, 64-char QR token or registration id, session of this event.
 */

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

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
        $eventId = $this->route('event')?->id;

        return [
            'method' => ['required', 'in:qr_scan,manual'],
            'qr_token' => ['required_if:method,qr_scan', 'string', 'size:64'],
            'registration_id' => ['required_if:method,manual', 'integer', 'exists:event_registrations,id'],
            // Scoped to this event's own sessions — without the `where`, a
            // valid schedule_id belonging to a *different* event would pass
            // validation and silently mislabel which session someone
            // attended.
            'schedule_id' => [
                'nullable',
                'integer',
                Rule::exists('event_schedules', 'id')->where('event_id', $eventId),
            ],
        ];
    }
}
