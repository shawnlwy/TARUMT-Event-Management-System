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
            $table->unsignedInteger('no_of_seats')->default(0);
            $table->mediumText('floor_plan_image')->nullable();
        });

        DB::table('venues')
            ->whereIn('venue_id', DB::table('venue_floor_plans')->select('venue_id'))
            ->update(['no_of_seats' => DB::raw('(SELECT no_of_seats FROM venue_floor_plans WHERE venue_floor_plans.venue_id = venues.venue_id)')]);

        Schema::table('venue_floor_plans', function (Blueprint $table) {
            $table->dropColumn('no_of_seats');
        });
    }

    public function down(): void
    {
        Schema::table('venue_floor_plans', function (Blueprint $table) {
            $table->unsignedInteger('no_of_seats')->default(0);
        });

        DB::table('venue_floor_plans')->update([
            'no_of_seats' => DB::raw('(SELECT no_of_seats FROM venues WHERE venues.venue_id = venue_floor_plans.venue_id)'),
        ]);

        Schema::table('venues', function (Blueprint $table) {
            $table->dropColumn(['no_of_seats', 'floor_plan_image']);
        });
    }
};
