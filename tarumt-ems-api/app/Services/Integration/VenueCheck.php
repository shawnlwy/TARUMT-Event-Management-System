<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Web Services between modules
 *           2.5 Participant & Capacity Management
 * Purpose:  Result object of the Module 3 venue check (found / no venue / unavailable).
 */

namespace App\Services\Integration;

/** The outcome of asking Module 3 about an event's venue. */
final class VenueCheck
{
    private function __construct(
        public readonly string $status, // found | no_venue | unavailable | not_configured
        public readonly ?int $capacity = null,
        public readonly ?string $venueName = null,
    ) {
    }

    public static function found(int $capacity, string $venueName): self
    {
        return new self('found', $capacity, $venueName);
    }

    public static function noVenue(): self
    {
        return new self('no_venue');
    }

    public static function unavailable(): self
    {
        return new self('unavailable');
    }

    public static function notConfigured(): self
    {
        return new self('not_configured');
    }

    /** Would this many seats fit? 0 means "no limit", which no real room allows. */
    public function allows(int $seats): bool
    {
        return $this->status !== 'found' || ($seats > 0 && $seats <= $this->capacity);
    }

    public function toArray(): array
    {
        return [
            'status' => $this->status,
            'venue_name' => $this->venueName,
            'venue_capacity' => $this->capacity,
        ];
    }
}
