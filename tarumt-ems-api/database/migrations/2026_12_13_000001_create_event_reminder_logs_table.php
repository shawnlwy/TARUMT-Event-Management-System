<?php

/**
 * Module 4 - Event Registration & Attendance Management
 * Author:   Wee Jun Ze
 * Function: 2.9 Reminders & Event Analytics
 * Purpose:  Creates the event_reminder_logs table.
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Module 4 — a record of every upcoming-event reminder, so the scheduler
 * (which runs every minute) never emails the same person twice for the same
 * session. New table only; no existing table is changed.
 *
 * One row per registration × session × start time × window (24 h / 1 h).
 * `starts_at` is part of the key so a session the organiser moves to a new
 * time gets fresh reminders for the new time.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('event_reminder_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('registration_id')->constrained('event_registrations')->cascadeOnDelete();
            $table->foreignId('schedule_id')->constrained('event_schedules')->cascadeOnDelete();
            $table->dateTime('starts_at');
            $table->unsignedTinyInteger('hours_before');            // 24 or 1
            $table->enum('status', ['sending', 'sent', 'failed', 'skipped']);
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->dateTime('next_attempt_at')->nullable();
            $table->dateTime('sent_at')->nullable();
            $table->timestamps();
            $table->unique(['registration_id', 'schedule_id', 'starts_at', 'hours_before'], 'reminder_occurrence_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_reminder_logs');
    }
};
