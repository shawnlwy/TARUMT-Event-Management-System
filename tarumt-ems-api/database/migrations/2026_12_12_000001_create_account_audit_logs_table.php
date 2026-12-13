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
        Schema::create('account_audit_logs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('actor_id')->index();
            $table->unsignedBigInteger('target_user_id')->index();
            $table->string('action', 40);
            $table->string('old_value', 40)->nullable();
            $table->string('new_value', 40)->nullable();
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('account_audit_logs');
    }
};
