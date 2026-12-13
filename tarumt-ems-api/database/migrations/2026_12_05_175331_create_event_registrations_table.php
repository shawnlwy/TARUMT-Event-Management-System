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
        Schema::create('event_registrations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained('events')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('qr_token', 64)->unique();
            $table->enum('status', ['registered', 'waitlisted', 'cancelled'])->default('registered');
            $table->unsignedInteger('waitlist_position')->nullable();
            $table->timestamp('registered_at')->useCurrent();
            $table->dateTime('cancelled_at')->nullable();
            $table->timestamps();
            $table->unique(['event_id', 'user_id']);
            $table->index(['event_id', 'status', 'waitlist_position']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('event_registrations');
    }
};
