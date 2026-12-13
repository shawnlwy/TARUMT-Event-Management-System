<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 * Purpose:  Validates a registration request (the client cannot set status, queue position or user).
 */

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * The only thing a registration request may carry is the attendee's
 * acknowledgement of a timetable clash. Everything else — who is
 * registering, the status, the queue position, the QR token — is decided
 * by RegistrationService from the authenticated account and the event's
 * state, so a crafted request body can't register someone else, skip the
 * queue or choose its own QR token (mass-assignment defence).
 */
class RegisterForEventRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // eligibility (event open, not own event, …) is enforced by RegistrationService
    }

    public function rules(): array
    {
        return [
            'acknowledge_clash' => ['sometimes', 'boolean'],
        ];
    }
}
