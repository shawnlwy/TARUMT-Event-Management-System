<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 * Purpose:  Strategy pattern - interface every check-in method implements.
 */

namespace App\Services\Attendance\CheckIn;

use App\Models\EventRegistration;

/**
 * Strategy pattern: "record attendance" is one task, but *how* a
 * registration is resolved depends on the method used at the scanning
 * station (camera QR scan vs. an organizer typing/clicking a name on a
 * roster). Each concrete strategy only has to know how to turn its own kind
 * of input into the EventRegistration being checked in; AttendanceService
 * stays unaware of that detail and just asks the selected strategy to
 * resolve it.
 */
interface CheckInStrategyInterface
{
    /**
     * Resolve the registration being checked in from the strategy-specific
     * payload (e.g. ['qr_token' => '...'] or ['registration_id' => 5]).
     *
     * @throws \App\Exceptions\CheckInFailedException when the input does not
     *         resolve to a valid, checkable-in registration.
     */
    public function resolveRegistration(array $payload): EventRegistration;

    /** The value stored in attendance_logs.check_in_method for this strategy. */
    public function method(): string;
}
