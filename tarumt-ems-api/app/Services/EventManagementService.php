<?php

namespace App\Services;

use App\Models\Event;
use Illuminate\Support\Facades\DB;

class EventManagementService
{
    public function createEvent(array $data, int $organizerId): Event
    {
        return DB::transaction(function () use ($data, $organizerId) {
            $status = !empty($data['submit_now']) ? 'pending_approval' : 'draft';
            $requiresReg = $data['requires_registration'] ?? true;

            $event = Event::create([
                'organizer_id'          => $organizerId,
                'category_id'           => $data['category_id'],
                'title'                 => $data['title'],
                'description'           => $data['description'],
                'banner_url'            => $data['banner_url'] ?? null,
                'requires_registration' => $requiresReg,
                'max_capacity'          => $requiresReg ? ($data['max_capacity'] ?? null) : null,
                'registration_deadline' => $requiresReg ? ($data['registration_deadline'] ?? null) : null,
                'status'                => $status,
            ]);

            foreach ($data['schedules'] as $session) {
                $event->schedules()->create([
                    'session_title'  => $session['session_title'],
                    'start_datetime' => $session['start_datetime'],
                    'end_datetime'   => $session['end_datetime'],
                    'notes'          => $session['notes'] ?? null,
                ]);
            }

            return $event->fresh(['category', 'schedules']);
        });
    }

    /**
     * Update an existing draft/revision_requested event and replace its schedules if provided.
     */
    public function updateEvent(Event $event, array $data): Event
    {
        if (!in_array($event->status, ['draft', 'revision_requested'])) {
            abort(422, "Only 'draft' or 'revision_requested' events can be edited.");
        }

        return DB::transaction(function () use ($event, $data) {
            $event->update(collect($data)->except('schedules')->toArray());

            if (isset($data['schedules'])) {
                $event->schedules()->delete();

                foreach ($data['schedules'] as $session) {
                    $event->schedules()->create([
                        'session_title'  => $session['session_title'],
                        'start_datetime' => $session['start_datetime'],
                        'end_datetime'   => $session['end_datetime'],
                        'notes'          => $session['notes'] ?? null,
                    ]);
                }
            }

            return $event->fresh(['category', 'schedules']);
        });
    }
}