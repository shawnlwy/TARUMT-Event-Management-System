<?php

namespace App\States\Event;

use App\Models\EventApproval;
use Illuminate\Support\Facades\DB;

class PendingApprovalState extends EventState
{
    public function unsubmit(): void
    {
        $this->event->update([
            'status' => 'draft',
        ]);
    }

    public function review(string $decision, ?string $remarks, int $adminId): void
    {
        DB::transaction(function () use ($decision, $remarks, $adminId) {
            // 1. Log the admin's decision in event_approvals
            EventApproval::create([
                'event_id'   => $this->event->id,
                'admin_id'   => $adminId,
                'decision'   => $decision,
                'remarks'    => $remarks,
                'decided_at' => now(),
            ]);

            // 2. Map decision to the next Event status
            $nextStatus = match ($decision) {
                'approved'           => 'approved',
                'revision_requested' => 'revision_requested',
                'rejected'           => 'cancelled',
            };

            $this->event->update([
                'status'              => $nextStatus,
                'cancellation_reason' => $decision === 'rejected' ? $remarks : null,
            ]);

            // 3. One-time Series approval: approve the parent series automatically on first event approval
            if ($decision === 'approved' && $this->event->series && $this->event->series->status === 'pending') {
                $this->event->series->update(['status' => 'approved']);
            }
        });
    }
}