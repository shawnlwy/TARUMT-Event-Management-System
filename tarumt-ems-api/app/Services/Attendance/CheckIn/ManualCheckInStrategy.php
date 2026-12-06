<?php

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
