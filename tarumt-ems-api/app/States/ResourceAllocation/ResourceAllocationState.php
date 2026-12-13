<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\States\ResourceAllocation;

use App\Models\EventResourceAllocation;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

abstract class ResourceAllocationState
{
    public function __construct(protected EventResourceAllocation $allocation) {}

    public function approve(?int $quantityApproved = null): void
    {
        throw new HttpException(422, "Cannot approve a resource allocation while its status is '{$this->allocation->status}'.");
    }

    public function reject(): void
    {
        throw new HttpException(422, "Cannot reject a resource allocation while its status is '{$this->allocation->status}'.");
    }

    public function collect(): void
    {
        throw new HttpException(422, "Cannot mark a resource allocation as collected while its status is '{$this->allocation->status}'.");
    }

    public function submitReturn(?int $quantityReturned = null, ?int $quantityMissing = null): void
    {
        throw new HttpException(422, "Cannot submit return for a resource allocation while its status is '{$this->allocation->status}'.");
    }

    public function confirmReturn(?int $quantityReturned = null, ?int $quantityMissing = null): void
    {
        throw new HttpException(422, "Cannot confirm return for a resource allocation while its status is '{$this->allocation->status}'.");
    }

    public function markMissing(?int $quantityMissing = null): void
    {
        throw new HttpException(422, "Cannot mark a resource allocation as missing while its status is '{$this->allocation->status}'.");
    }

    public function withdraw(string $reason, ?int $actorId = null): void
    {
        throw new HttpException(422, "Cannot withdraw a resource allocation while its status is '{$this->allocation->status}'.");
    }

    protected function performWithdraw(string $reason, ?int $actorId = null): void
    {
        $this->allocation->update([
            'status'          => 'withdrawn',
            'withdraw_reason' => $reason,
        ]);
    }

    /**
     * Resolve and validate [quantity_returned, quantity_missing] against quantity_approved.
     *
     * @return array{0: int, 1: int}
     */
    protected function resolveReturnQuantities(?int $quantityReturned, ?int $quantityMissing): array
    {
        $approved = (int) ($this->allocation->quantity_approved ?? $this->allocation->quantity_requested);

        if ($quantityReturned === null && $quantityMissing === null) {
            if (
                $this->allocation->status === 'returned_pending'
                && ($this->allocation->quantity_returned + $this->allocation->quantity_missing) === $approved
            ) {
                return [(int) $this->allocation->quantity_returned, (int) $this->allocation->quantity_missing];
            }

            return [$approved, 0];
        }

        $returned = $quantityReturned ?? ($approved - $quantityMissing);
        $missing  = $quantityMissing ?? ($approved - $returned);

        if ($returned < 0 || $missing < 0 || ($returned + $missing) !== $approved) {
            throw ValidationException::withMessages([
                'quantity_returned' => [
                    "Returned quantity ({$returned}) plus missing quantity ({$missing}) must equal approved quantity ({$approved}).",
                ],
            ]);
        }

        return [$returned, $missing];
    }

    /**
     * Resolve and validate [quantity_returned, quantity_missing] when marking missing.
     *
     * @return array{0: int, 1: int}
     */
    protected function resolveMissingQuantities(?int $quantityMissing): array
    {
        $approved = (int) ($this->allocation->quantity_approved ?? $this->allocation->quantity_requested);
        $missing  = $quantityMissing
            ?? (in_array($this->allocation->status, ['returned_pending', 'missing_pending']) && $this->allocation->quantity_missing > 0
                ? (int) $this->allocation->quantity_missing
                : $approved);

        if ($missing < 1 || $missing > $approved) {
            throw ValidationException::withMessages([
                'quantity_missing' => [
                    "Missing quantity ({$missing}) must be between 1 and approved quantity ({$approved}).",
                ],
            ]);
        }

        return [$approved - $missing, $missing];
    }
}
