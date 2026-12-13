<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventResourceAllocation;
use App\Models\Resource;
use App\Services\EventManagementService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ResourceController extends Controller
{
    public function __construct(protected EventManagementService $eventService) {}

    /**
     * List resources (non-admins see 'available' only).
     * Optionally attach available_quantity for ?event_id= or ?start_datetime=&end_datetime=.
     * GET /api/resources
     */
    public function index(Request $request)
    {
        $isAdmin = $request->user()->role?->name === 'admin';

        $query = Resource::query()->orderBy('name');

        if (!$isAdmin) {
            $query->where('status', 'available');
        }

        $start          = null;
        $end            = null;
        $excludeEventId = null;

        if ($request->filled('event_id')) {
            $event = Event::with('schedules')->findOrFail($request->integer('event_id'));

            if ($event->schedules->isNotEmpty()) {
                $start          = $event->schedules->map(fn ($s) => $s->bookingStart())->min();
                $end            = $event->schedules->map(fn ($s) => $s->bookingEnd())->max();
                $excludeEventId = $event->id;
            }
        } elseif ($request->filled('start_datetime') && $request->filled('end_datetime')) {
            $validated = $request->validate([
                'start_datetime' => 'required|date',
                'end_datetime'   => 'required|date|after:start_datetime',
            ]);

            $start = Carbon::parse($validated['start_datetime']);
            $end   = Carbon::parse($validated['end_datetime']);
        }

        $resources = $query->get();

        if ($start !== null && $end !== null) {
            $resources->each(function (Resource $resource) use ($start, $end, $excludeEventId) {
                $resource->setAttribute(
                    'available_quantity',
                    $this->eventService->getAvailableQuantity($resource, $start, $end, $excludeEventId)
                );
            });
        }

        return response()->json(['data' => $resources]);
    }

    /**
     * Organizer: Sync pending resource requests for an approved or published event.
     * PUT /api/events/{id}/resources
     */
    public function syncEventResources(Request $request, int $id)
    {
        $event = Event::findOrFail($id);

        if (!$event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        if (!in_array($event->status, ['approved', 'published'])) {
            return response()->json([
                'message' => 'Resources can only be booked after the event has been approved.',
            ], 422);
        }

        $validated = $request->validate([
            'resources'                      => 'present|array',
            'resources.*.resource_id'        => 'required|exists:resources,id',
            'resources.*.quantity_requested' => 'required|integer|min:1',
            'resources.*.start_datetime'     => 'nullable|date',
            'resources.*.end_datetime'       => 'nullable|date|after:resources.*.start_datetime',
        ]);

        $this->eventService->syncEventResources($event, $validated['resources']);

        return response()->json([
            'message' => 'Event resources updated successfully.',
            'event'   => $event->fresh(['schedules', 'resourceAllocations.resource']),
        ]);
    }

    /**
     * Organizer: Mark an approved resource allocation as collected.
     * PATCH /api/resource-allocations/{allocation}/collect
     */
    public function collect(Request $request, EventResourceAllocation $allocation)
    {
        if (!$allocation->event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $allocation->state()->collect();

        return response()->json([
            'message'    => 'Resource allocation marked as collected.',
            'allocation' => $allocation->fresh(['resource', 'event']),
        ]);
    }

    /**
     * Organizer: Mark a collected (or previously missing) resource allocation as returned (pending admin confirmation).
     * PATCH /api/resource-allocations/{allocation}/return
     */
    public function submitReturn(Request $request, EventResourceAllocation $allocation)
    {
        if (!$allocation->event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $validated = $request->validate([
            'quantity_returned' => 'nullable|integer|min:0',
            'quantity_missing'  => 'nullable|integer|min:0',
        ]);

        $allocation->state()->submitReturn(
            $validated['quantity_returned'] ?? null,
            $validated['quantity_missing'] ?? null
        );

        return response()->json([
            'message'    => 'Resource return submitted for admin confirmation.',
            'allocation' => $allocation->fresh(['resource', 'event']),
        ]);
    }

    /**
     * Organizer: Report an approved resource allocation as missing (full or partial quantity).
     * PATCH /api/resource-allocations/{allocation}/missing
     */
    public function markMissing(Request $request, EventResourceAllocation $allocation)
    {
        if (!$allocation->event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $validated = $request->validate([
            'quantity_missing' => 'nullable|integer|min:1',
        ]);

        $allocation->state()->markMissing($validated['quantity_missing'] ?? null);

        return response()->json([
            'message'    => 'Resource allocation marked as missing.',
            'allocation' => $allocation->fresh(['resource', 'event']),
        ]);
    }

    /**
     * Organizer: Withdraw a pending or approved resource allocation with a required reason.
     * PATCH /api/resource-allocations/{allocation}/withdraw
     */
    public function withdraw(Request $request, EventResourceAllocation $allocation)
    {
        if (!$allocation->event->canBeManagedBy($request->user())) {
            return response()->json(['message' => 'Unauthorized: You do not own this event.'], 403);
        }

        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:500',
        ]);

        $allocation->state()->withdraw($validated['reason'], $request->user()->id);

        return response()->json([
            'message'    => 'Resource allocation withdrawn.',
            'allocation' => $allocation->fresh(['resource', 'event']),
        ]);
    }

    /**
     * Admin: Create a new resource.
     * POST /api/admin/resources
     */
    public function store(Request $request)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $validated = $request->validate([
            'name'           => 'required|string|max:120',
            'category'       => 'nullable|string|max:80',
            'total_quantity' => 'required|integer|min:1',
            'status'         => 'sometimes|in:available,maintenance,retired',
        ]);

        $resource = Resource::create($validated);

        return response()->json([
            'message'  => 'Resource created successfully.',
            'resource' => $resource,
        ], 201);
    }

    /**
     * Admin: Update an existing resource.
     * PUT /api/admin/resources/{resource}
     */
    public function update(Request $request, Resource $resource)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $validated = $request->validate([
            'name'           => 'required|string|max:120',
            'category'       => 'nullable|string|max:80',
            'total_quantity' => 'required|integer|min:0',
            'status'         => 'sometimes|in:available,maintenance,retired',
        ]);

        $resource->update($validated);

        return response()->json([
            'message'  => 'Resource updated successfully.',
            'resource' => $resource->fresh(),
        ]);
    }

    /**
     * Admin: Delete a resource (blocked if active pending or approved allocations exist on non-cancelled events).
     * DELETE /api/admin/resources/{resource}
     */
    public function destroy(Request $request, Resource $resource)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $hasActiveAllocations = $resource->allocations()
            ->whereIn('status', ['pending', 'approved', 'collected', 'returned_pending', 'missing_pending', 'missing'])
            ->whereHas('event', fn ($q) => $q->where('status', '!=', 'cancelled'))
            ->exists();

        if ($hasActiveAllocations) {
            return response()->json([
                'message' => 'Cannot delete this resource because active pending or approved allocations exist on non-cancelled events.',
            ], 422);
        }

        $resource->delete();

        return response()->json(['message' => 'Resource deleted successfully.']);
    }

    /**
     * Admin: Approve (with optional partial quantity_approved), reject, confirm return, or mark missing.
     * PATCH /api/admin/resource-allocations/{allocation}/review
     */
    public function reviewAllocation(Request $request, EventResourceAllocation $allocation)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $validated = $request->validate([
            'status'            => 'required|in:approved,rejected,collected,returned,missing',
            'quantity_approved' => 'nullable|integer|min:1',
            'quantity_returned' => 'nullable|integer|min:0',
            'quantity_missing'  => 'nullable|integer|min:0',
        ]);

        match ($validated['status']) {
            'approved'  => $allocation->state()->approve($validated['quantity_approved'] ?? null),
            'rejected'  => $allocation->state()->reject(),
            'collected' => $allocation->state()->collect(),
            'returned'  => $allocation->state()->confirmReturn(
                $validated['quantity_returned'] ?? null,
                $validated['quantity_missing'] ?? null
            ),
            'missing'   => $allocation->state()->markMissing($validated['quantity_missing'] ?? null),
        };

        $fresh = $allocation->fresh(['resource', 'event']);

        return response()->json([
            'message'    => "Resource allocation updated (status: {$fresh->status}).",
            'allocation' => $fresh,
        ]);
    }

    /**
     * Admin: Review an event's resource allocations either per-item or approve all pending normally.
     * PATCH /api/admin/events/{id}/resources/review
     */
    public function reviewEventResources(Request $request, int $id)
    {
        if ($request->user()->role?->name !== 'admin') {
            return response()->json(['message' => 'Unauthorized: Admin access required.'], 403);
        }

        $validated = $request->validate([
            'approve_all'                   => 'sometimes|boolean',
            'decisions'                     => 'required_without:approve_all|array|min:1',
            'decisions.*.allocation_id'     => 'required|integer|exists:event_resource_allocations,id',
            'decisions.*.status'            => 'required|in:approved,rejected,collected,returned,missing',
            'decisions.*.quantity_approved' => 'nullable|integer|min:1',
            'decisions.*.quantity_returned' => 'nullable|integer|min:0',
            'decisions.*.quantity_missing'  => 'nullable|integer|min:0',
        ]);

        $event = Event::findOrFail($id);

        DB::transaction(function () use ($event, $validated) {
            if (!empty($validated['approve_all'])) {
                $pendingAllocations = $event->resourceAllocations()->where('status', 'pending')->get();

                if ($pendingAllocations->isEmpty()) {
                    abort(422, 'No pending resource allocations found for this event.');
                }

                foreach ($pendingAllocations as $allocation) {
                    $allocation->state()->approve();
                }

                return;
            }

            foreach ($validated['decisions'] as $item) {
                $allocation = $event->resourceAllocations()->findOrFail($item['allocation_id']);

                match ($item['status']) {
                    'approved'  => $allocation->state()->approve($item['quantity_approved'] ?? null),
                    'rejected'  => $allocation->state()->reject(),
                    'collected' => $allocation->state()->collect(),
                    'returned'  => $allocation->state()->confirmReturn(
                        $item['quantity_returned'] ?? null,
                        $item['quantity_missing'] ?? null
                    ),
                    'missing'   => $allocation->state()->markMissing($item['quantity_missing'] ?? null),
                };
            }
        });

        return response()->json([
            'message' => 'Event resource allocations reviewed successfully.',
            'event'   => $event->fresh(['schedules', 'resourceAllocations.resource']),
        ]);
    }
}
