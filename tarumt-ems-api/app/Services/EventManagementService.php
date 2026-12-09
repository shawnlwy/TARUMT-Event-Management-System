<?php

namespace App\Services;

use App\Models\Event;
use App\Models\EventSeries;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class EventManagementService
{
    public function createEvent(array $data, User $user): Event
    {
        return DB::transaction(function () use ($data, $user) {
            $status      = !empty($data['submit_now']) ? 'pending_approval' : 'draft';
            $requiresReg = $data['requires_registration'] ?? true;
            $seriesId    = $data['series_id'] ?? null;

            if (!empty($data['previous_event_id'])) {
                if (!$seriesId) {
                    abort(422, 'You must select or create a series to link a previous event.');
                }

                $series = $series ?? EventSeries::findOrFail($seriesId);

                if ($series->owner_id !== $user->id) {
                    abort(403, 'Only the Series Owner can attach past events to this series.');
                }

                $pastEvent = Event::findOrFail($data['previous_event_id']);

                if ($pastEvent->organizer_id !== $user->id) {
                    abort(403, 'You can only attach past events that you organized.');
                }

                if ($pastEvent->series_id !== null) {
                    abort(422, 'That event already belongs to a series.');
                }

                $pastEvent->update([
                    'series_id'     => $seriesId,
                    'edition_label' => $data['previous_edition_label'] ?? $pastEvent->edition_label,
                ]);
            }

            // Case A: First-time creation — create new Series (pending) + first Event together
            if (!empty($data['new_series_name'])) {
                $series = EventSeries::create([
                    'owner_id'    => $user->id,
                    'name'        => $data['new_series_name'],
                    'description' => $data['new_series_description'] ?? null,
                    'status'      => 'pending',
                ]);
                $seriesId = $series->id;
            }
            // Case B: Subsequent edition — verify user is Series Owner or authorized Co-Organizer
            elseif ($seriesId) {
                $series = EventSeries::findOrFail($seriesId);

                if (!$series->canCreateEditionBy($user)) {
                    abort(403, 'You do not have permission to create an edition under this series.');
                }

                if (!$series->isApproved()) {
                    abort(422, 'This series is still pending Admin approval.');
                }

                // Consume the single-event pass if created by a Co-Organizer (not the Series Owner)
                if ($user->id !== $series->owner_id) {
                    $series->coOrganizers()->detach($user->id);
                }
            }

            $event = Event::create([
                'organizer_id'          => $user->id,
                'series_id'             => $seriesId,
                'category_id'           => $data['category_id'],
                'title'                 => $data['title'],
                'edition_label'         => $data['edition_label'] ?? null,
                'description'           => $data['description'],
                'banner_url'            => $data['banner_url'] ?? null,
                'requires_registration' => $requiresReg,
                'max_capacity'          => $requiresReg ? ($data['max_capacity'] ?? null) : null,
                'registration_deadline' => $requiresReg ? ($data['registration_deadline'] ?? null) : null,
                'status'                => $status,
            ]);

            foreach ($data['schedules'] as $session) {
                $event->schedules()->create([
                    'session_title'         => $session['session_title'],
                    'setup_start_datetime'  => $session['setup_start_datetime'] ?? null,
                    'start_datetime'        => $session['start_datetime'],
                    'end_datetime'          => $session['end_datetime'],
                    'teardown_end_datetime' => $session['teardown_end_datetime'] ?? null,
                    'notes'                 => $session['notes'] ?? null,
                ]);
            }

            return $event->fresh(['category', 'series', 'schedules']);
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
                        'session_title'         => $session['session_title'],
                        'setup_start_datetime'  => $session['setup_start_datetime'] ?? null,
                        'start_datetime'        => $session['start_datetime'],
                        'end_datetime'          => $session['end_datetime'],
                        'teardown_end_datetime' => $session['teardown_end_datetime'] ?? null,
                        'notes'                 => $session['notes'] ?? null,
                    ]);
                }
            }

            return $event->fresh(['category', 'schedules']);
        });
    }
}