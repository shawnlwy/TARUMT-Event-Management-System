<?php

namespace App\States\EventStaff;

class ApprovedStaffState extends EventStaffState
{
    public function revoke(int $deciderId): void
    {
        $this->staff->update([
            'status'     => 'revoked',
            'decided_by' => $deciderId,
            'decided_at' => now(),
        ]);
    }
}
