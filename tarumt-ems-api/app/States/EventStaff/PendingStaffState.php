<?php

namespace App\States\EventStaff;

class PendingStaffState extends EventStaffState
{
    public function approve(int $deciderId): void
    {
        $this->staff->update([
            'status'     => 'approved',
            'decided_by' => $deciderId,
            'decided_at' => now(),
        ]);
    }

    public function reject(int $deciderId): void
    {
        $this->staff->update([
            'status'     => 'rejected',
            'decided_by' => $deciderId,
            'decided_at' => now(),
        ]);
    }
}
