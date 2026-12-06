<?php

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
