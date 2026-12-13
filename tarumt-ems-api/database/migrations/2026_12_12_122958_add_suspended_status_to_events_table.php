<?php
/**
 * Contributors: CHEE CHUUN MUN
 */


use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::statement("ALTER TABLE events MODIFY COLUMN status ENUM('draft', 'pending_approval', 'revision_requested', 'approved', 'published', 'cancelled', 'completed', 'suspended') NOT NULL DEFAULT 'draft'");

        Schema::table('events', function (Blueprint $table) {
            $table->text('suspension_reason')->nullable()->after('cancellation_reason');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('events', function (Blueprint $table) {
            $table->dropColumn('suspension_reason');
        });

        DB::statement("ALTER TABLE events MODIFY COLUMN status ENUM('draft', 'pending_approval', 'revision_requested', 'approved', 'published', 'cancelled', 'completed') NOT NULL DEFAULT 'draft'");
    }
};
