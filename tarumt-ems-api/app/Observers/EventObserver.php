<?php

namespace App\Observers;

use App\Models\Event;
use App\Models\FeedbackForm;

class EventObserver
{
    public function updating(Event $event): void
    {
        // Automatically stamp published_at the moment status becomes 'published'
        if ($event->isDirty('status') && $event->status === 'published' && is_null($event->published_at)) {
            $event->published_at = now();
        }
    }
}