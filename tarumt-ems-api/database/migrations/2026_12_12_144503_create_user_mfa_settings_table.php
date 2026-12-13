<?php

/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_mfa_settings', function (Blueprint $table) {
            $table->id();

            $table->foreignId('user_id')
                ->unique()
                ->constrained('users')
                ->cascadeOnDelete();

            $table->text('totp_secret');
            $table->timestamp('confirmed_at')->nullable();
            $table->text('recovery_codes')->nullable();
            $table->unsignedBigInteger('last_used_totp_step')->nullable();

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_mfa_settings');
    }
};