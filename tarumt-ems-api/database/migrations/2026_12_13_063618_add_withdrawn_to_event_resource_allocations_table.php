<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::statement("ALTER TABLE event_resource_allocations MODIFY COLUMN status ENUM('pending', 'approved', 'rejected', 'withdrawn', 'collected', 'returned_pending', 'returned', 'missing_pending', 'missing') NOT NULL DEFAULT 'pending'");

        Schema::table('event_resource_allocations', function (Blueprint $table) {
            $table->string('withdraw_reason', 500)->nullable()->after('status');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('event_resource_allocations', function (Blueprint $table) {
            $table->dropColumn('withdraw_reason');
        });

        DB::statement("ALTER TABLE event_resource_allocations MODIFY COLUMN status ENUM('pending', 'approved', 'rejected', 'collected', 'returned_pending', 'returned', 'missing_pending', 'missing') NOT NULL DEFAULT 'pending'");
    }
};
