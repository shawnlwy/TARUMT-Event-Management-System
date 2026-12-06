<?php

namespace App\Services\Attendance\CheckIn;

use App\Exceptions\CheckInFailedException;
use App\Models\EventRegistration;

/**
 * Concrete Strategy: resolve the registration from a scanned QR token.
 */
class QrCheckInStrategy implements CheckInStrategyInterface
{
    public function resolveRegistration(array $payload): EventRegistration
    {
        $token = (string) ($payload['qr_token'] ?? '');

        $registration = EventRegistration::where('qr_token', $token)->first();

        if (! $registration) {
            throw new CheckInFailedException('QR code not recognised.');
        }

        return $registration;
    }

    public function method(): string
    {
        return 'qr_scan';
    }
}
