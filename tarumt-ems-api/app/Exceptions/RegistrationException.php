<?php

namespace App\Exceptions;

use Exception;

/**
 * Thrown by RegistrationService for business-rule failures (already
 * registered, event closed, etc). Caught by EventRegistrationController and
 * turned into a 422 response.
 */
class RegistrationException extends Exception
{
}
