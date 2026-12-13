<?php
/**
 * Contributors: CHEE CHUUN MUN, LIEW JE YI, TAN LI JUN, WEE JUN ZE
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): CHEE CHUUN MUN, WEE JUN ZE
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
        Schema::table('events', function (Blueprint $table) {
            // 1. Add boolean flag (default true so existing registration events still work)
            $table->boolean('requires_registration')->default(true)->after('banner_url');

            // 2. Make max_capacity nullable for open walk-in events
            $table->unsignedInteger('max_capacity')->nullable()->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('events', function (Blueprint $table) {
            $table->dropColumn('requires_registration');
            $table->unsignedInteger('max_capacity')->nullable(false)->change();
        });
    }
};
