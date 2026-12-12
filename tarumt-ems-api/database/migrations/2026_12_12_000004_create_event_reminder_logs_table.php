<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('event_reminder_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('registration_id')->constrained('event_registrations')->cascadeOnDelete();
            $table->foreignId('schedule_id')->constrained('event_schedules')->cascadeOnDelete();
            $table->dateTime('starts_at');
            $table->unsignedTinyInteger('hours_before');
            $table->string('status', 16);
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->dateTime('next_attempt_at')->nullable();
            $table->dateTime('sent_at')->nullable();
            $table->timestamps();
            $table->unique(['registration_id', 'schedule_id', 'starts_at', 'hours_before'], 'reminder_occurrence_unique');
        });
    }
    public function down(): void { Schema::dropIfExists('event_reminder_logs'); }
};
