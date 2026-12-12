<?php

namespace App\States\ResourceAllocation;

class ApprovedAllocationState extends ResourceAllocationState
{
    public function collect(): void
    {
        $this->allocation->update([
            'status' => 'collected',
        ]);
    }
}
