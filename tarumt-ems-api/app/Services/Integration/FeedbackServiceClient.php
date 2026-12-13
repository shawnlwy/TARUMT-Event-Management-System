<?php
/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 * Purpose:  Calls Module 5's rating-summary web service to see whether an event's feedback form is open.
 */
namespace App\Services\Integration;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class FeedbackServiceClient
{
    public function forEvent(int $eventId): ?array
    {
        $base = rtrim((string) config('integration.feedback_service.base_url'), '/');
        if ($base === '') {
            return null;
        }

        try {
            $response = Http::acceptJson()
                ->timeout(config('integration.feedback_service.timeout', 3))
                ->get("{$base}/api/webservices/events/{$eventId}/rating-summary");
        } catch (ConnectionException) {
            return null;
        }

        $form = $response->json('data');
        if (! $response->successful()
            || ($form['has_feedback_form'] ?? false) !== true
            || ! is_int($form['form_id'] ?? null)
            || ! is_bool($form['is_open'] ?? null)) {
            return null;
        }

        return $form;
    }
}
