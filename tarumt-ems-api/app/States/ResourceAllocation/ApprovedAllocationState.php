<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\States\ResourceAllocation;

class ApprovedAllocationState extends ResourceAllocationState
{
    public function collect(): void
    {
        $this->allocation->update([
            'status' => 'collected',
        ]);
    }

    public function withdraw(string $reason, ?int $actorId = null): void
    {
        $this->performWithdraw($reason, $actorId);
    }
}
