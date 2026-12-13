<?php
/**
 * Contributors: CHEE CHUUN MUN
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): WEE JUN ZE, LIEW JE YI, TAN LI JUN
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
        Schema::create('attendance_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('registration_id')->constrained('event_registrations')->cascadeOnDelete();
            $table->foreignId('schedule_id')->nullable()->constrained('event_schedules')->nullOnDelete();
            $table->foreignId('checked_in_by')->nullable()->constrained('users');
            $table->enum('check_in_method', ['qr_scan', 'manual'])->default('qr_scan');
            $table->timestamp('checked_in_at')->useCurrent();
            $table->unique(['registration_id', 'schedule_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('attendance_logs');
    }
};
