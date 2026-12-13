<?php
/**
 * Contributors: LIM WEI YANG
 * Related Module Owners (inferred from scope): LIM WEI YANG
 */


use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $statuses = ['active', 'inactive', 'maintenance'];
        if (DB::table('venues')->whereNotIn('status', $statuses)->exists()) {
            throw new RuntimeException('Resolve unsupported venue statuses before converting the status column.');
        }

        Schema::table('venues', function (Blueprint $table) use ($statuses) {
            $table->enum('status', $statuses)->default('active')->change();
            $table->dropColumn('no_of_seats');
        });
    }

    public function down(): void
    {
        Schema::table('venues', function (Blueprint $table) {
            $table->string('status')->default('active')->change();
            $table->unsignedInteger('no_of_seats')->default(0);
        });
    }
};
