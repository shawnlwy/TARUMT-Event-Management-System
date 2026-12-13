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
        Schema::table('venues', function (Blueprint $table) {
            $table->dropColumn('block_location');
        });
    }

    public function down(): void
    {
        Schema::table('venues', function (Blueprint $table) {
            $table->string('block_location', 100)->nullable();
        });
    }
};
