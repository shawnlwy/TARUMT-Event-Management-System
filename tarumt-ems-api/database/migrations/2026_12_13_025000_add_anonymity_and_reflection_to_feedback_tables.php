<?php

/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Adds is_anonymous & updated_at to feedback_submissions (for anonymous feedback & edit-own-feedback)
 *              and reflection_notes to feedback_forms (for official evaluation summary / organizer action plans).
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('feedback_submissions', function (Blueprint $table) {
            $table->boolean('is_anonymous')->default(false)->after('evaluation_type');
            $table->timestamp('updated_at')->nullable()->after('submitted_at');
        });

        Schema::table('feedback_forms', function (Blueprint $table) {
            $table->text('reflection_notes')->nullable()->after('closes_at');
        });
    }

    public function down(): void
    {
        Schema::table('feedback_submissions', function (Blueprint $table) {
            $table->dropColumn(['is_anonymous', 'updated_at']);
        });

        Schema::table('feedback_forms', function (Blueprint $table) {
            $table->dropColumn('reflection_notes');
        });
    }
};
