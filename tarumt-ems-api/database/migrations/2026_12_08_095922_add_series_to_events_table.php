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
            $table->foreignId('series_id')->nullable()->after('organizer_id')
                ->constrained('event_series')->nullOnDelete();
            $table->string('edition_label')->nullable()->after('title'); // e.g., "2026 Edition"
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('events', function (Blueprint $table) {
            //
        });
    }
};
