<?php
/**
 * Contributors: CHEE CHUUN MUN, TAN LI JUN
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): CHEE CHUUN MUN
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
        Schema::create('event_series_co_organizers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('series_id')->constrained('event_series')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['series_id', 'user_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('event_series_co_organizers');
    }
};
