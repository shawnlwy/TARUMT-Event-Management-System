<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\States\Event;

use App\Models\EventApproval;
use Illuminate\Support\Facades\DB;

class PendingApprovalState extends EventState
{
    public function unsubmit(): void
    {
        $this->transitionTo('draft');
    }

    public function review(string $decision, ?string $remarks, int $adminId): void
    {
        DB::transaction(function () use ($decision, $remarks, $adminId) {
            // Map decision to the next Event status
            $nextStatus = match ($decision) {
                'approved'           => 'approved',
                'revision_requested' => 'revision_requested',
                'rejected'           => 'cancelled',
            };

            $this->transitionTo($nextStatus, [
                'cancellation_reason' => $decision === 'rejected' ? $remarks : null,
            ], $remarks, $adminId);

            // Record the admin's decision in event_approvals
            EventApproval::create([
                'event_id'   => $this->event->id,
                'admin_id'   => $adminId,
                'decision'   => $decision,
                'remarks'    => $remarks,
                'decided_at' => now(),
            ]);

            // One-time Series approval: approve the parent series automatically on first event approval
            if ($decision === 'approved' && $this->event->series && $this->event->series->status === 'pending') {
                $this->event->series->update(['status' => 'approved']);
            }
        });
    }
}
