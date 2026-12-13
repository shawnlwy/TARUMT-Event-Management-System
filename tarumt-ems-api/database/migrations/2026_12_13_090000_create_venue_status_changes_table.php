<?php
/**
 * Contributors: LIM WEI YANG
 * Related Module Owners (inferred from scope): LIM WEI YANG
 */


use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('venue_status_changes', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('venue_id')->nullable();
            $table->foreign('venue_id')->references('venue_id')->on('venues')->nullOnDelete();
            $table->foreignId('venue_booking_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('actor_name', 150)->nullable();
            $table->string('previous_status', 32);
            $table->string('new_status', 32);
            $table->text('remarks')->nullable();
            $table->timestamp('created_at');
            $table->index(['venue_id', 'id']);
            $table->index(['venue_booking_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('venue_status_changes');
    }
};
