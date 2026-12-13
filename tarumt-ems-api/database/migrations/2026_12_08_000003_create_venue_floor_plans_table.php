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
        Schema::create('venue_floor_plans', function (Blueprint $table) {
            $table->unsignedInteger('venue_id')->primary();
            $table->foreign('venue_id')->references('venue_id')->on('venues')->cascadeOnDelete();
            $table->json('layout');
            $table->mediumText('preview_png');
            $table->unsignedInteger('no_of_seats');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('venue_floor_plans');
    }
};
