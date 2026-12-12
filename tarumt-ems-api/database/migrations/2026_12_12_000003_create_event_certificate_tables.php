<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('event_certificate_settings', function (Blueprint $table) {
            $table->foreignId('event_id')->primary()->constrained('events')->cascadeOnDelete();
            $table->boolean('enabled')->default(false);
            $table->unsignedTinyInteger('minimum_percentage')->default(100);
            $table->timestamps();
        });
        Schema::create('event_certificates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('registration_id')->unique()->constrained('event_registrations');
            $table->uuid('reference')->unique();
            $table->string('recipient_name');
            $table->string('event_title');
            $table->dateTime('event_ended_at');
            $table->foreignId('issued_by')->constrained('users');
            $table->dateTime('issued_at');
            $table->dateTime('revoked_at')->nullable();
            $table->foreignId('revoked_by')->nullable()->constrained('users');
            $table->string('revocation_reason', 200)->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_certificates');
        Schema::dropIfExists('event_certificate_settings');
    }
};
