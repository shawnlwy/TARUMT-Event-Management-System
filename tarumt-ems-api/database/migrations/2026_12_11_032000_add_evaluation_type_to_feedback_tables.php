<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Adds target_type to feedback_questions and evaluation_type to feedback_submissions
 *              to distinguish Participant Event Feedback ('event') from Staff Organizer Evaluation ('organizer').
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('feedback_questions', function (Blueprint $table) {
            $table->enum('target_type', ['event', 'organizer'])
                ->default('event')
                ->after('form_id');
        });

        Schema::table('feedback_submissions', function (Blueprint $table) {
            $table->enum('evaluation_type', ['event', 'organizer'])
                ->default('event')
                ->after('user_id');
        });
    }

    public function down(): void
    {
        Schema::table('feedback_questions', function (Blueprint $table) {
            $table->dropColumn('target_type');
        });

        Schema::table('feedback_submissions', function (Blueprint $table) {
            $table->dropColumn('evaluation_type');
        });
    }
};
