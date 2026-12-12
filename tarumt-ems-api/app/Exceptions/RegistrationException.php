<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.1 Event Browsing & Registration
 *           2.2 Registration Management & Cancellation
 *           2.3 Waiting List Management
 *           2.5 Participant & Capacity Management
 * Purpose:  Thrown when a registration rule fails; becomes a 422 JSON response.
 */

namespace App\Exceptions;

use Exception;

/**
 * Thrown by RegistrationService for business-rule failures (already
 * registered, event closed, offer expired, etc). Caught by
 * EventRegistrationController and turned into a 422 response.
 *
 * `field` is set when the failure belongs to one specific form field (e.g.
 * an unacknowledged timetable clash), so the client can show it next to
 * that field instead of as a generic banner.
 */
class RegistrationException extends Exception
{
    public function __construct(string $message, public readonly ?string $field = null)
    {
        parent::__construct($message);
    }

    public function toResponse()
    {
        $body = ['message' => $this->getMessage()];

        if ($this->field) {
            $body['errors'] = [$this->field => [$this->getMessage()]];
        }

        return response()->json($body, 422);
    }
}
