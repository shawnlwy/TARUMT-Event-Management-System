<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.6 QR Code Check-in
 * Purpose:  Strategy pattern - finds the registration picked by hand from the roster.
 */

namespace App\Services\Attendance\CheckIn;

use App\Exceptions\CheckInFailedException;
use App\Models\EventRegistration;

/**
 * Concrete Strategy: resolve the registration from an organizer manually
 * picking a participant off the roster (no QR code available/working).
 */
class ManualCheckInStrategy implements CheckInStrategyInterface
{
    public function resolveRegistration(array $payload): EventRegistration
    {
        $registration = EventRegistration::find($payload['registration_id'] ?? null);

        if (! $registration) {
            throw new CheckInFailedException('Registration not found.');
        }

        return $registration;
    }

    public function method(): string
    {
        return 'manual';
    }
}
