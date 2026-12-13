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
        $usesMySql = in_array(DB::getDriverName(), ['mysql', 'mariadb'], true);

        if ($usesMySql) {
            if (DB::table('venues')->where('id', '>', 4294967295)->exists()) {
                throw new RuntimeException('A venue ID exceeds the unsigned INT range.');
            }

            Schema::table('venue_bookings', function (Blueprint $table) {
                $table->dropForeign(['venue_id']);
            });

            DB::statement('ALTER TABLE venues CHANGE id venue_id INT UNSIGNED NOT NULL AUTO_INCREMENT');

            Schema::table('venue_bookings', function (Blueprint $table) {
                $table->unsignedInteger('venue_id')->change();
                $table->foreign('venue_id')->references('venue_id')->on('venues');
            });
        } else {
            Schema::table('venues', function (Blueprint $table) {
                $table->renameColumn('id', 'venue_id');
            });
        }

        Schema::table('venues', function (Blueprint $table) {
            $table->renameColumn('name', 'venue_name');
            $table->renameColumn('facilities_notes', 'description');
            $table->string('block_location', 100)->nullable()->change();
            $table->string('status')->default('active')->change();
            $table->string('venue_type')->default('Unspecified');
            $table->unsignedInteger('parent_venue_id')->nullable();
            $table->boolean('has_children')->default(false);
            $table->string('floor')->nullable();
            $table->boolean('is_bookable')->default(true);
        });

        Schema::table('venues', function (Blueprint $table) {
            $table->foreign('parent_venue_id')->references('venue_id')->on('venues');
        });

        DB::table('venues')->where('status', 'available')->update(['status' => 'active']);
        DB::table('venues')->where('status', 'unavailable')->update(['status' => 'inactive']);
    }

    public function down(): void
    {
        throw new RuntimeException('Reverting this migration would discard venue hierarchy and booking settings. Restore a pre-migration backup to revert it.');
    }
};
