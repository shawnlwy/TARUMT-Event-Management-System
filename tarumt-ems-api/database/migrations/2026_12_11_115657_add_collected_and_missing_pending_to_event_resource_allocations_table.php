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
     * Run the migrations.
     */
    public function up(): void
    {
        DB::statement("ALTER TABLE event_resource_allocations MODIFY COLUMN status ENUM('pending', 'approved', 'rejected', 'collected', 'returned_pending', 'returned', 'missing_pending', 'missing') NOT NULL DEFAULT 'pending'");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement("ALTER TABLE event_resource_allocations MODIFY COLUMN status ENUM('pending', 'approved', 'rejected', 'returned_pending', 'returned', 'missing') NOT NULL DEFAULT 'pending'");
    }
};
