<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: Shared by all Module 4 functions
 *           2.9 Reminders & Event Analytics
 * Purpose:  Schedules reminders and e-mails registrants when Module 2 cancels an event.
 */

namespace App\Providers;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Notifications\RegistrationStatusChanged;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\ServiceProvider;

/**
 * Module 4's reactions to changes other modules make, kept in Module 4's own
 * provider so no other module's files (AppServiceProvider, Event's
 * #[ObservedBy]) need touching.
 */
class Module4ServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // Module 2 cancels an event by setting its status to 'cancelled'.
        // Everyone holding a seat or a place in the queue is told by email
        // straight away, instead of only finding out next time they open
        // the app. Their registrations stay as they are, so tickets and
        // queue places still show what they had (the event's status says
        // it is off).
        Event::updated(function (Event $event) {
            if (! $event->wasChanged('status') || $event->status !== 'cancelled') {
                return;
            }

            // Only once Module 2's change has committed (straight away if it
            // isn't in a transaction): nobody is told about a cancellation
            // that was then rolled back.
            DB::afterCommit(function () use ($event) {
                EventRegistration::with('user')
                    ->where('event_id', $event->id)
                    ->whereIn('status', ['registered', 'waitlisted'])
                    ->get()
                    ->each(function (EventRegistration $registration) {
                        // One failed email must neither fail Module 2's cancel
                        // request (the event is already cancelled) nor stop
                        // the rest of the list from being told.
                        try {
                            $registration->user?->notify(new RegistrationStatusChanged($registration->id, 'event_cancelled'));
                        } catch (\Throwable $e) {
                            report($e);
                        }
                    });
            });
        });

        // Upcoming Event Reminder: checked every minute, registered here
        // rather than in routes/console.php so no shared file changes.
        // Needs the scheduler running: `php artisan schedule:work` locally,
        // or a cron entry running `php artisan schedule:run` every minute.
        $this->callAfterResolving(Schedule::class, function (Schedule $schedule) {
            $schedule->command('events:send-reminders')->everyMinute()->withoutOverlapping(15);
        });
    }
}
