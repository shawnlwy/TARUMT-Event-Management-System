<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\States\ResourceAllocation;

class MissingAllocationState extends ResourceAllocationState
{
    public function submitReturn(?int $quantityReturned = null, ?int $quantityMissing = null): void
    {
        [$returned, $missing] = $this->resolveReturnQuantities($quantityReturned, $quantityMissing);

        $this->allocation->update([
            'status'            => 'returned_pending',
            'quantity_returned' => $returned,
            'quantity_missing'  => $missing,
        ]);
    }
}
