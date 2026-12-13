<?php
/**
 * Contributors: CHEE CHUUN MUN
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
            $table->unsignedBigInteger('category_id')->nullable()->change();
            $table->string('title', 200)->nullable()->change();
            $table->text('description')->nullable()->change();
        });

        Schema::table('event_schedules', function (Blueprint $table) {
            $table->string('session_title', 150)->nullable()->change();
            $table->dateTime('start_datetime')->nullable()->change();
            $table->dateTime('end_datetime')->nullable()->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('events', function (Blueprint $table) {
            $table->unsignedBigInteger('category_id')->nullable(false)->change();
            $table->string('title', 200)->nullable(false)->change();
            $table->text('description')->nullable(false)->change();
        });

        Schema::table('event_schedules', function (Blueprint $table) {
            $table->string('session_title', 150)->nullable(false)->change();
            $table->dateTime('start_datetime')->nullable(false)->change();
            $table->dateTime('end_datetime')->nullable(false)->change();
        });
    }
};
