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

            // A rejected event must not leave its new series stuck as 'pending' forever:
            // nothing could ever approve it, and its name would stay taken.
            if ($decision === 'rejected') {
                $this->closePendingSeries();
            }
        });
    }

    /**
     * Called when this event is rejected. If its series is still pending:
     *  - and this was its only event, remove the empty series so the organizer can start again;
     *  - otherwise mark the series rejected.
     */
    private function closePendingSeries(): void
    {
        $series = $this->event->series;

        if (!$series || $series->status !== 'pending') {
            return;
        }

        $otherEvents = $series->events()->where('id', '!=', $this->event->id)->exists();

        if ($otherEvents) {
            $series->update(['status' => 'rejected']);

            return;
        }

        // Keep the cancelled event (and its history), just detach it from the series being removed.
        $this->event->update(['series_id' => null]);
        $series->delete();
    }
}
