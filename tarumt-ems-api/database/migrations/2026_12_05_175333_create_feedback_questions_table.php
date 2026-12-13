<?php
/**
 * Contributors: CHEE CHUUN MUN
 * Related Module Owners (inferred from scope): LIEW JE YI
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
        Schema::create('feedback_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('form_id')->constrained('feedback_forms')->cascadeOnDelete();
            $table->string('question_text', 500);
            $table->enum('question_type', ['rating', 'text', 'multiple_choice']);
            $table->json('options_json')->nullable();
            $table->boolean('is_required')->default(true);
            $table->unsignedInteger('display_order')->default(1);
            $table->timestamp('created_at')->useCurrent();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('feedback_questions');
    }
};
