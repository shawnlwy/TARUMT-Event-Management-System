<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.9 Reminders & Event Analytics
 * Purpose:  Scheduled command (every minute) that sends due reminders and retries failures.
 */

namespace App\Console\Commands;

use App\Models\EventRegistration;
use App\Models\EventReminderLog;
use App\Models\EventSchedule;
use App\Notifications\EventReminder;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * Upcoming Event Reminder.
 *
 * Run every minute by the scheduler (Module4ServiceProvider). For each
 * session of a published event starting within the next 24 hours, everyone
 * holding a seat (status `registered`, account active) is emailed once in
 * the 24-hour window and once more in the final hour. Waiting-list,
 * cancelled and suspended people are not.
 *
 * Never twice: each reminder is first claimed as a row in
 * event_reminder_logs (unique per registration × session × start time ×
 * window, taken under a row lock), and only the run that claims it sends.
 * A failed send is retried up to 3 times, 5 minutes apart.
 */
class SendEventReminders extends Command
{
    protected $signature = 'events:send-reminders {--dry-run : Only count who is due, without sending or recording anything}';

    protected $description = 'Email registered attendees 24 hours and 1 hour before each session';

    public function handle(): int
    {
        $now = now();
        $sent = $failed = $due = 0;

        EventSchedule::query()
            ->where('start_datetime', '>', $now)
            ->where('start_datetime', '<=', $now->copy()->addDay())
            ->whereHas('event', fn ($q) => $q->where('status', 'published')->where('requires_registration', true))
            ->with('event')
            ->chunkById(50, function ($schedules) use ($now, &$sent, &$failed, &$due) {
                foreach ($schedules as $schedule) {
                    // Inside the last hour it's the 1-hour reminder; otherwise the 24-hour one.
                    $hoursBefore = $schedule->start_datetime->lte($now->copy()->addHour()) ? 1 : 24;

                    EventRegistration::where('event_id', $schedule->event_id)
                        ->where('status', 'registered')
                        ->whereHas('user', fn ($q) => $q->where('status', 'active'))
                        ->with('user')
                        ->chunkById(100, function ($registrations) use ($schedule, $hoursBefore, &$sent, &$failed, &$due) {
                            foreach ($registrations as $registration) {
                                if ($this->option('dry-run')) {
                                    $due++;
                                    continue;
                                }
                                match ($this->remind($schedule, $registration, $hoursBefore)) {
                                    'sent' => $sent++,
                                    'failed' => $failed++,
                                    default => null,
                                };
                            }
                        });
                }
            });

        $this->info($this->option('dry-run')
            ? "Due now: {$due} (nothing sent or recorded)"
            : "Reminders sent: {$sent}; failed: {$failed}");

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    /** @return 'sent'|'failed'|'skipped' */
    private function remind(EventSchedule $schedule, EventRegistration $registration, int $hoursBefore): string
    {
        $key = [
            'registration_id' => $registration->id,
            'schedule_id' => $schedule->id,
            'starts_at' => $schedule->start_datetime,
            'hours_before' => $hoursBefore,
        ];

        $log = $this->claim($key);
        if (! $log) {
            return 'skipped'; // already sent, being sent by another run, or out of retries
        }

        try {
            $registration->user->notify(new EventReminder($schedule, $registration->id, $hoursBefore));
        } catch (\Throwable $e) {
            report($e);
            $log->update(['status' => 'failed', 'next_attempt_at' => now()->addMinutes(5)]);

            return 'failed';
        }

        $log->update(['status' => 'sent', 'sent_at' => now()]);

        return 'sent';
    }

    /**
     * Take the right to send this reminder: a new row, or a failed one whose
     * retry is due. Returns null when someone else holds it or it's done.
     */
    private function claim(array $key): ?EventReminderLog
    {
        try {
            return DB::transaction(function () use ($key) {
                $log = EventReminderLog::where($key)->lockForUpdate()->first();

                if (! $log) {
                    return EventReminderLog::create($key + ['status' => 'sending', 'attempts' => 1]);
                }

                $retryDue = $log->status === 'failed'
                    && $log->attempts < EventReminderLog::MAX_ATTEMPTS
                    && (! $log->next_attempt_at || $log->next_attempt_at->lte(now()));

                if (! $retryDue) {
                    return null;
                }

                $log->update(['status' => 'sending', 'attempts' => $log->attempts + 1]);

                return $log;
            });
        } catch (UniqueConstraintViolationException) {
            return null; // another run created the row a moment earlier
        }
    }
}
