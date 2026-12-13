<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\States\ResourceAllocation;

class ReturnedPendingAllocationState extends ResourceAllocationState
{
    public function confirmReturn(?int $quantityReturned = null, ?int $quantityMissing = null): void
    {
        [$returned, $missing] = $this->resolveReturnQuantities($quantityReturned, $quantityMissing);

        $this->allocation->update([
            'status'            => $missing > 0 ? 'missing' : 'returned',
            'quantity_returned' => $returned,
            'quantity_missing'  => $missing,
        ]);
    }

    public function markMissing(?int $quantityMissing = null): void
    {
        [$returned, $missing] = $this->resolveMissingQuantities($quantityMissing);

        $this->allocation->update([
            'status'            => 'missing',
            'quantity_returned' => $returned,
            'quantity_missing'  => $missing,
        ]);
    }
}
