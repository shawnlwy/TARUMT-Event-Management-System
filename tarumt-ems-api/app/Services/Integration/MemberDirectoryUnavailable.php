<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Signals that Module 1's member search couldn't be used, so Module 4 falls back.
 */

namespace App\Services\Integration;

use RuntimeException;

/** Module 1's member search is not configured, unreachable or answered badly. */
class MemberDirectoryUnavailable extends RuntimeException
{
}
