<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

namespace App\Models;
use App\States\ResourceAllocation\ApprovedAllocationState;
use App\States\ResourceAllocation\CollectedAllocationState;
use App\States\ResourceAllocation\MissingAllocationState;
use App\States\ResourceAllocation\MissingPendingAllocationState;
use App\States\ResourceAllocation\PendingAllocationState;
use App\States\ResourceAllocation\RejectedAllocationState;
use App\States\ResourceAllocation\ResourceAllocationState;
use App\States\ResourceAllocation\ReturnedAllocationState;
use App\States\ResourceAllocation\ReturnedPendingAllocationState;
use Illuminate\Database\Eloquent\Model;

class EventResourceAllocation extends Model
{
    protected $fillable = [
        'event_id', 'resource_id', 'quantity_requested',
        'quantity_approved', 'quantity_returned', 'quantity_missing',
        'start_datetime', 'end_datetime', 'status', 'withdraw_reason'
    ];
    protected $casts = [
        'quantity_requested' => 'integer',
        'quantity_approved'  => 'integer',
        'quantity_returned'  => 'integer',
        'quantity_missing'   => 'integer',
        'start_datetime'     => 'datetime',
        'end_datetime'       => 'datetime',
    ];

    public function event() { return $this->belongsTo(Event::class); }
    public function resource() { return $this->belongsTo(Resource::class); }

    public function state(): ResourceAllocationState
    {
        return match ($this->status) {
            'pending'          => new PendingAllocationState($this),
            'approved'         => new ApprovedAllocationState($this),
            'rejected'         => new RejectedAllocationState($this),
            'collected'        => new CollectedAllocationState($this),
            'returned_pending' => new ReturnedPendingAllocationState($this),
            'returned'         => new ReturnedAllocationState($this),
            'missing_pending'  => new MissingPendingAllocationState($this),
            'missing'          => new MissingAllocationState($this),
            default            => new class($this) extends ResourceAllocationState {},
        };
    }
}
