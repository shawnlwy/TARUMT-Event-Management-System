<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Http\Requests\Concerns;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Validation\Validator;

/**
 * Shared schedule rules for the event planning module.
 *
 * - Setup start and teardown end are required whenever sessions are saved.
 * - Every session must sit inside the setup/teardown window.
 * - Registration deadline must be before the first session starts.
 */
trait ValidatesEventSchedule
{
    /**
     * Sessions that will actually be saved (same rule as EventManagementService::persistSchedules).
     * Keys are preserved so errors point at the right schedules.{i} row.
     */
    protected function savedSessions(): Collection
    {
        return collect($this->input('schedules', []))->filter(fn ($s) =>
            !empty($s['session_title'])
            || !empty($s['start_datetime'])
            || !empty($s['end_datetime'])
            || !empty($s['notes'])
        );
    }

    /** Minutes after midnight for a stored "Y-m-d H:i" value, in campus time. */
    private function minutesOfDay(string $value): int
    {
        $dt = Carbon::parse($value);

        return $dt->hour * 60 + $dt->minute;
    }

    protected function validateEventSchedule(Validator $validator): void
    {
        $earliest = 5 * 60;

        $sessions = $this->savedSessions();
        $setup    = $this->input('setup_start_datetime');
        $teardown = $this->input('teardown_end_datetime');

        foreach (['setup_start_datetime' => $setup, 'teardown_end_datetime' => $teardown] as $field => $val) {
            if ($val) {
                $dt = Carbon::parse($val);
                if ($dt->minute % 30 !== 0 || $dt->second !== 0) {
                    $validator->errors()->add($field, 'Time must be on a 30-minute interval (e.g., :00 or :30).');
                }
            }
        }

        if ($sessions->isNotEmpty()) {
            if (!$setup) {
                $validator->errors()->add('setup_start_datetime', 'Setup start is required for the event.');
            }
            if (!$teardown) {
                $validator->errors()->add('teardown_end_datetime', 'Teardown end is required for the event.');
            }
        }

        if ($setup && $this->minutesOfDay($setup) < $earliest) {
            $validator->errors()->add('setup_start_datetime', 'Setup start cannot be earlier than 5:00 AM.');
        }

        if ($setup && $teardown && strtotime($teardown) <= strtotime($setup)) {
            $validator->errors()->add('teardown_end_datetime', 'Teardown end must be after setup start.');
        }

        $starts = $sessions->pluck('start_datetime')->filter()->map(fn ($v) => strtotime($v));
        $ends   = $sessions->pluck('end_datetime')->filter()->map(fn ($v) => strtotime($v));

        if ($setup && $starts->isNotEmpty() && strtotime($setup) > $starts->min()) {
            $validator->errors()->add('setup_start_datetime', 'Setup start must be before or equal to the first session start.');
        }
        if ($teardown && $ends->isNotEmpty() && strtotime($teardown) < $ends->max()) {
            $validator->errors()->add('teardown_end_datetime', 'Teardown end must be after or equal to the last session end.');
        }

        foreach ($sessions as $i => $s) {
            if (!empty($s['start_datetime']) && $this->minutesOfDay($s['start_datetime']) < $earliest) {
                $validator->errors()->add("schedules.{$i}.start_datetime", 'Session cannot start earlier than 5:00 AM.');
            }
            if ($setup && !empty($s['start_datetime']) && strtotime($s['start_datetime']) < strtotime($setup)) {
                $validator->errors()->add("schedules.{$i}.start_datetime", 'Session must start within the event setup and teardown window.');
            }
            if ($teardown && !empty($s['end_datetime']) && strtotime($s['end_datetime']) > strtotime($teardown)) {
                $validator->errors()->add("schedules.{$i}.end_datetime", 'Session must end within the event setup and teardown window.');
            }
        }

        $deadline = $this->input('registration_deadline');
        if ($deadline && $starts->isNotEmpty() && strtotime($deadline) >= $starts->min()) {
            $validator->errors()->add('registration_deadline', 'Registration deadline must be before the first session starts.');
        }
    }
}
