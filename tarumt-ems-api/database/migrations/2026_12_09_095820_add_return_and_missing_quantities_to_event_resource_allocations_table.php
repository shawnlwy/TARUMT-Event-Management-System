<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('event_resource_allocations', function (Blueprint $table) {
            $table->unsignedInteger('quantity_returned')->default(0)->after('quantity_approved');
            $table->unsignedInteger('quantity_missing')->default(0)->after('quantity_returned');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('event_resource_allocations', function (Blueprint $table) {
            $table->dropColumn(['quantity_returned', 'quantity_missing']);
        });
    }
};
