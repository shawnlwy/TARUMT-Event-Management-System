<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Cancelling an event used to leave its pending/approved venue bookings in place, and venue
     * availability only looks at the booking status, so those venues stayed blocked.
     * The code now releases them on cancel; this frees the ones already stuck.
     */
    public function up(): void
    {
        $stuck = DB::table('venue_bookings')
            ->whereIn('status', ['pending', 'approved'])
            ->whereIn('event_id', DB::table('events')->where('status', 'cancelled')->select('id'))
            ->get(['id', 'remarks']);

        // Row by row (a handful at most) so the remarks are appended in a way every database supports.
        foreach ($stuck as $booking) {
            $note = trim(($booking->remarks ? $booking->remarks . ' | ' : '') . 'Released: the event was cancelled.');

            DB::table('venue_bookings')
                ->where('id', $booking->id)
                ->update(['status' => 'cancelled', 'remarks' => $note]);
        }
    }

    /**
     * Released bookings are not restored: the events they belonged to are cancelled.
     */
    public function down(): void
    {
        //
    }
};
