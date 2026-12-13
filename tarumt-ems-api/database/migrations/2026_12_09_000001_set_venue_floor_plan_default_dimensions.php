<?php
/**
 * Contributors: CHEE CHUUN MUN, LIM WEI YANG
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): LIM WEI YANG
 */


use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('venue_floor_plans', function (Blueprint $table) {
            $table->unsignedSmallInteger('width')->default(1800)->change();
            $table->unsignedSmallInteger('height')->default(1800)->change();
        });
    }

    public function down(): void
    {
        Schema::table('venue_floor_plans', function (Blueprint $table) {
            $table->unsignedSmallInteger('width')->default(960)->change();
            $table->unsignedSmallInteger('height')->default(600)->change();
        });
    }
};
