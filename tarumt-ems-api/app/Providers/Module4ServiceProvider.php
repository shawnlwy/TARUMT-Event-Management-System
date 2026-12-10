<?php

namespace App\Providers;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Notifications\RegistrationStatusChanged;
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

            EventRegistration::with('user')
                ->where('event_id', $event->id)
                ->whereIn('status', ['registered', 'waitlisted'])
                ->get()
                ->each(fn (EventRegistration $registration) => $registration->user?->notify(
                    new RegistrationStatusChanged($registration->id, 'event_cancelled'),
                ));
        });
    }
}
