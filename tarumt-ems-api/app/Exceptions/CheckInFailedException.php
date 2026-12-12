<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 * Purpose:  Thrown when a check-in is refused; the message is shown at the door.
 */

namespace App\Exceptions;

use Exception;

/**
 * Thrown by a CheckInStrategyInterface implementation when the given input
 * cannot be resolved to a checkable-in registration (unknown/forged QR
 * token, cancelled registration, wrong event, etc). Caught by
 * AttendanceController and turned into a 422 response — deliberately a
 * generic exception type so the HTTP layer never leaks *why* a token was
 * rejected (don't help an attacker distinguish "unknown token" from
 * "belongs to another event").
 */
class CheckInFailedException extends Exception
{
}
