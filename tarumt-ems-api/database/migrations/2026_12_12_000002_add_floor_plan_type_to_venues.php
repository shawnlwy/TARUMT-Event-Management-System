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
        Schema::table('venues', function (Blueprint $table) {
            $table->string('floor_plan_type', 10)->nullable();
        });

        DB::table('venues')
            ->whereIn('venue_id', DB::table('venue_floor_plans')->select('venue_id'))
            ->update(['floor_plan_type' => 'drawn']);

        DB::table('venues')->whereNotNull('floor_plan_image')
            ->update(['floor_plan_type' => 'upload']);
    }

    public function down(): void
    {
        Schema::table('venues', function (Blueprint $table) {
            $table->dropColumn('floor_plan_type');
        });
    }
};
