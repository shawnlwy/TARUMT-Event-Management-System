<?php
/**
 * Contributors: CHEE CHUUN MUN, LIM WEI YANG
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): LIM WEI YANG
 */


use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('venue_bookings', function (Blueprint $table) {
            $table->unsignedBigInteger('event_id')->nullable()->change();
            $table->enum('status', ['pending', 'approved', 'completed', 'rejected', 'cancelled'])
                ->default('pending')->change();
        });
    }

    public function down(): void
    {
        if (DB::table('venue_bookings')->whereNull('event_id')->orWhere('status', 'completed')->exists()) {
            throw new RuntimeException('Resolve event-less and Completed bookings before rolling back this migration.');
        }

        Schema::table('venue_bookings', function (Blueprint $table) {
            $table->unsignedBigInteger('event_id')->nullable(false)->change();
            $table->enum('status', ['pending', 'approved', 'rejected', 'cancelled'])->default('pending')->change();
        });
    }
};
