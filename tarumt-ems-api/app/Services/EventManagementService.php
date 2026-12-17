<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Services;

use App\Models\Event;
use App\Models\EventResourceAllocation;
use App\Models\EventSeries;
use App\Models\Resource;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class EventManagementService
{
    public function __construct(protected ImageValidationService $imageValidator) {}

    public function createEvent(array $data, User $user): Event
    {
        return DB::transaction(function () use ($data, $user) {
            $status      = !empty($data['submit_now']) ? 'pending_approval' : 'draft';
            $requiresReg = $data['requires_registration'] ?? true;
            $seriesId    = $data['series_id'] ?? null;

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
                    abort(422, $series->status === 'rejected'
                        ? 'This series was rejected by the Admin.'
                        : 'This series is still pending Admin approval.');
                }

                // Consume the single-event pass if created by a Co-Organizer (not the Series Owner)
                if ($user->id !== $series->owner_id) {
                    $series->coOrganizers()->detach($user->id);
                }
            }

            // Link a past event to the series. This runs after the series exists, so it also works
            // together with "create a new series" (Case A above).
            if (!empty($data['previous_event_id'])) {
                if (!$seriesId) {
                    abort(422, 'You must select or create a series to link a previous event.');
                }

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

            $event = Event::create([
                'organizer_id'          => $user->id,
                'series_id'             => $seriesId,
                'category_id'           => $data['category_id'] ?? null,
                'title'                 => $data['title'] ?? null,
                'edition_label'         => $data['edition_label'] ?? null,
                'description'           => $data['description'] ?? null,
                'banner_url'            => $data['banner_url'] ?? null,
                'requires_registration' => $requiresReg,
                'requires_venue'        => $data['requires_venue'] ?? true,
                'max_capacity'          => $requiresReg ? ($data['max_capacity'] ?? null) : null,
                'registration_deadline' => $requiresReg ? ($data['registration_deadline'] ?? null) : null,
                'status'                => $status,
            ]);

            $this->persistSchedules($event, $data['schedules'] ?? [], $data);

            if (!empty($data['banner_images'])) {
                $this->syncBannerImages($event, $data['banner_images']);
            }

            return $event->fresh(['category', 'series', 'schedules', 'bannerImages']);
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
            $attributes = collect($data)->except(['schedules', 'banner_images', 'setup_start_datetime', 'teardown_end_datetime'])->toArray();

            // Same rule as createEvent(): capacity and deadline only make sense when registration is required.
            if (array_key_exists('requires_registration', $attributes) && !$attributes['requires_registration']) {
                $attributes['max_capacity']          = null;
                $attributes['registration_deadline'] = null;
            }

            $event->update($attributes);

            if (array_key_exists('schedules', $data)) {
                $event->schedules()->delete();
                $this->persistSchedules($event, $data['schedules'] ?? [], $data);
            } else {
                // Setup/teardown are event-wide. If only they changed, apply them to the existing sessions.
                $this->updateSetupAndTeardown($event, $data);
            }

            if (array_key_exists('banner_images', $data)) {
                $this->syncBannerImages($event, $data['banner_images'] ?? []);
            }

            return $event->fresh(['category', 'series', 'schedules', 'bannerImages']);
        });
    }

    /**
     * Persist non-empty schedule rows for an event.
     * Setup start and teardown end are event-wide: the same values are stored on every session row.
     * Falls back to per-session values when the event-level ones are not sent.
     */
    protected function persistSchedules(Event $event, array $schedules, array $shared = []): void
    {
        $setup    = $shared['setup_start_datetime'] ?? null;
        $teardown = $shared['teardown_end_datetime'] ?? null;

        foreach ($schedules as $session) {
            $hasAny = !empty($session['session_title'])
                || !empty($session['start_datetime'])
                || !empty($session['end_datetime'])
                || !empty($session['notes']);

            if (!$hasAny) {
                continue;
            }

            $event->schedules()->create([
                'session_title'         => $session['session_title'] ?? null,
                'setup_start_datetime'  => ($setup ?? $session['setup_start_datetime'] ?? null) ? Carbon::parse($setup ?? $session['setup_start_datetime'], 'Asia/Kuala_Lumpur')->utc() : null,
                'start_datetime'        => empty($session['start_datetime']) ? null : Carbon::parse($session['start_datetime'], 'Asia/Kuala_Lumpur')->utc(),
                'end_datetime'          => empty($session['end_datetime']) ? null : Carbon::parse($session['end_datetime'], 'Asia/Kuala_Lumpur')->utc(),
                'teardown_end_datetime' => ($teardown ?? $session['teardown_end_datetime'] ?? null) ? Carbon::parse($teardown ?? $session['teardown_end_datetime'], 'Asia/Kuala_Lumpur')->utc() : null,
                'notes'                 => $session['notes'] ?? null,
            ]);
        }
    }

    /**
     * Apply new event-wide setup start / teardown end to existing schedule rows.
     */
    protected function updateSetupAndTeardown(Event $event, array $data): void
    {
        $changes = [];

        if (!empty($data['setup_start_datetime'])) {
            $changes['setup_start_datetime'] = Carbon::parse($data['setup_start_datetime'], 'Asia/Kuala_Lumpur')->utc();
        }

        if (!empty($data['teardown_end_datetime'])) {
            $changes['teardown_end_datetime'] = Carbon::parse($data['teardown_end_datetime'], 'Asia/Kuala_Lumpur')->utc();
        }

        if ($changes) {
            $event->schedules()->update($changes);
        }
    }

    /**
     * Validate and replace banner images for an event.
     */
    public function syncBannerImages(Event $event, array $images): void
    {
        $event->bannerImages()->delete();

        foreach (array_values($images) as $index => $item) {
            $validated = $this->imageValidator->validateBase64($item['data'], "banner_images.{$index}.data");

            $event->images()->create([
                'type'       => 'banner',
                'image_data' => $validated['image_data'],
                'mime_type'  => $validated['mime_type'],
                'file_size'  => $validated['file_size'],
                'caption'    => $item['caption'] ?? null,
                'sort_order' => $index,
            ]);
        }
    }

    /**
     * Sync an approved/published event's pending resource allocations inside a transaction with row-level stock locking.
     */
    public function syncEventResources(Event $event, array $items): void
    {
        if (!in_array($event->status, ['approved', 'published'])) {
            abort(422, 'Resources can only be booked after the event has been approved.');
        }

        DB::transaction(function () use ($event, $items) {
            $event->resourceAllocations()->where('status', 'pending')->delete();

            if (empty($items)) {
                return;
            }

            $schedules = $event->schedules()->get();
            if ($schedules->isEmpty()) {
                throw ValidationException::withMessages([
                    'schedules' => ['Event must have at least one schedule before allocating resources.'],
                ]);
            }

            $defaultStart = $schedules->map(fn ($s) => $s->bookingStart())->min();
            $defaultEnd   = $schedules->map(fn ($s) => $s->bookingEnd())->max();

            foreach ($items as $index => $item) {
                $resource = Resource::whereKey($item['resource_id'])->lockForUpdate()->firstOrFail();

                if ($resource->status !== 'available') {
                    throw ValidationException::withMessages([
                        "resources.{$index}.resource_id" => [
                            "Resource '{$resource->name}' is currently {$resource->status} and unavailable for allocation.",
                        ],
                    ]);
                }

                // Times without an offset are campus (Kuala Lumpur) time; the database and the schedules use UTC.
                $start = !empty($item['start_datetime'])
                    ? Carbon::parse($item['start_datetime'], 'Asia/Kuala_Lumpur')->utc()
                    : Carbon::parse($defaultStart)->utc();
                $end = !empty($item['end_datetime'])
                    ? Carbon::parse($item['end_datetime'], 'Asia/Kuala_Lumpur')->utc()
                    : Carbon::parse($defaultEnd)->utc();

                if ($end->lte($start)) {
                    throw ValidationException::withMessages([
                        "resources.{$index}.end_datetime" => [
                            "Allocation end time for '{$resource->name}' must be after its start time.",
                        ],
                    ]);
                }

                $qtyRequested = (int) $item['quantity_requested'];
                $available    = $this->getAvailableQuantity($resource, $start, $end);

                if ($qtyRequested > $available) {
                    throw ValidationException::withMessages([
                        "resources.{$index}.quantity_requested" => [
                            "Insufficient stock for '{$resource->name}': requested {$qtyRequested}, only {$available} remaining for this time window.",
                        ],
                    ]);
                }

                $event->resourceAllocations()->create([
                    'resource_id'        => $resource->id,
                    'quantity_requested' => $qtyRequested,
                    'quantity_approved'  => null,
                    'start_datetime'     => $start,
                    'end_datetime'       => $end,
                    'status'             => 'pending',
                ]);
            }
        });
    }

    /**
     * Calculate remaining available stock for a resource during a given time window.
     */
    public function getAvailableQuantity(Resource $resource, $start, $end, ?int $excludeEventId = null): int
    {
        if ($resource->status !== 'available') {
            return 0;
        }

        $startDt = Carbon::parse($start);
        $endDt   = Carbon::parse($end);

        $usedInWindow = EventResourceAllocation::where('resource_id', $resource->id)
            ->whereIn('status', ['pending', 'approved', 'collected', 'returned_pending', 'missing_pending'])
            ->whereHas('event', fn ($q) => $q->where('status', '!=', 'cancelled'))
            ->when($excludeEventId !== null, fn ($q) => $q->where('event_id', '!=', $excludeEventId))
            ->where('start_datetime', '<', $endDt)
            ->where('end_datetime', '>', $startDt)
            ->selectRaw('COALESCE(SUM(COALESCE(quantity_approved, quantity_requested)), 0) as total_used')
            ->value('total_used');

        $missingCount = EventResourceAllocation::where('resource_id', $resource->id)
            ->where('status', 'missing')
            ->whereHas('event', fn ($q) => $q->where('status', '!=', 'cancelled'))
            ->selectRaw('COALESCE(SUM(quantity_missing), 0) as total_missing')
            ->value('total_missing');

        return max(0, (int) $resource->total_quantity - (int) $usedInWindow - (int) $missingCount);
    }
}
