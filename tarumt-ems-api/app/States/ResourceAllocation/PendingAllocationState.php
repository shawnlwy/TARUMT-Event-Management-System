<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\States\ResourceAllocation;

use App\Models\EventResourceAllocation;
use App\Models\Resource;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PendingAllocationState extends ResourceAllocationState
{
    public function approve(?int $quantityApproved = null): void
    {
        DB::transaction(function () use ($quantityApproved) {
            $resource = Resource::whereKey($this->allocation->resource_id)->lockForUpdate()->firstOrFail();

            if ($resource->status !== 'available') {
                throw ValidationException::withMessages([
                    'status' => ["Resource '{$resource->name}' is currently {$resource->status} and cannot be approved."],
                ]);
            }

            $qtyApproved = $quantityApproved ?? $this->allocation->quantity_requested;

            if ($qtyApproved < 1) {
                throw ValidationException::withMessages([
                    'quantity_approved' => ['Approved quantity must be at least 1. Reject the request instead.'],
                ]);
            }

            if ($qtyApproved > $this->allocation->quantity_requested) {
                throw ValidationException::withMessages([
                    'quantity_approved' => [
                        "Approved quantity ({$qtyApproved}) cannot exceed requested quantity ({$this->allocation->quantity_requested}).",
                    ],
                ]);
            }

            $usedByOthers = EventResourceAllocation::where('resource_id', $resource->id)
                ->where('id', '!=', $this->allocation->id)
                ->whereIn('status', ['pending', 'approved', 'collected', 'returned_pending', 'missing_pending'])
                ->whereHas('event', fn ($q) => $q->where('status', '!=', 'cancelled'))
                ->where('start_datetime', '<', $this->allocation->end_datetime)
                ->where('end_datetime', '>', $this->allocation->start_datetime)
                ->selectRaw('COALESCE(SUM(COALESCE(quantity_approved, quantity_requested)), 0) as total_used')
                ->value('total_used');

            $missingCount = EventResourceAllocation::where('resource_id', $resource->id)
                ->where('id', '!=', $this->allocation->id)
                ->where('status', 'missing')
                ->whereHas('event', fn ($q) => $q->where('status', '!=', 'cancelled'))
                ->selectRaw('COALESCE(SUM(quantity_missing), 0) as total_missing')
                ->value('total_missing');

            $available = max(0, (int) $resource->total_quantity - (int) $usedByOthers - (int) $missingCount);

            if ($qtyApproved > $available) {
                throw ValidationException::withMessages([
                    'quantity_approved' => [
                        "Insufficient stock for '{$resource->name}': cannot approve {$qtyApproved}, only {$available} available.",
                    ],
                ]);
            }

            $this->allocation->update([
                'status'            => 'approved',
                'quantity_approved' => $qtyApproved,
            ]);
        });
    }

    public function reject(): void
    {
        $this->allocation->update([
            'status'            => 'rejected',
            'quantity_approved' => 0,
        ]);
    }

    public function withdraw(string $reason, ?int $actorId = null): void
    {
        $this->performWithdraw($reason, $actorId);
    }
}
