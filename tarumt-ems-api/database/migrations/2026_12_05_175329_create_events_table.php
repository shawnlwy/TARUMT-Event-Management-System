<?php
/**
 * Contributors: CHEE CHUUN MUN, TAN LI JUN
 * Type: Shared / integrated
 * Related Module Owners (inferred from scope): TAN LI JUN, CHEE CHUUN MUN, LIM WEI YANG, WEE JUN ZE, LIEW JE YI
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
        Schema::create('events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organizer_id')->constrained('users');
            $table->foreignId('category_id')->constrained('event_categories');
            $table->string('title', 200);
            $table->text('description');
            $table->string('banner_url')->nullable();
            $table->unsignedInteger('max_capacity')->default(0);
            $table->dateTime('registration_deadline')->nullable();
            $table->enum('status', [
                'draft', 'pending_approval', 'revision_requested',
                'approved', 'published', 'cancelled', 'completed',
            ])->default('draft')->index();
            $table->text('cancellation_reason')->nullable();
            $table->dateTime('published_at')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('events');
    }
};
