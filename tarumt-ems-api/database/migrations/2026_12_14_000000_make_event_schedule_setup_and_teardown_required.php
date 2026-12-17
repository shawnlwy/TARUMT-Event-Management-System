<?php

/**
 * Author: CHEE CHUUN MUN
 * Module: Module 2 - Event Planning and Approval
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;


return new class extends Migration
{
    /**
     * Make setup start and teardown end required on every schedule row.
     *
     * Existing rows without a setup or teardown time are backfilled from the
     * session's own start and end. If a row has neither, the migration stops
     * before the column change, so the data can be fixed first. The backfill
     * itself has already run by then, which is safe to repeat on the next run.
     */
    public function up(): void
    {
        DB::table('event_schedules')
            ->whereNull('setup_start_datetime')
            ->whereNotNull('start_datetime')
            ->update(['setup_start_datetime' => DB::raw('start_datetime')]);

        DB::table('event_schedules')
            ->whereNull('teardown_end_datetime')
            ->whereNotNull('end_datetime')
            ->update(['teardown_end_datetime' => DB::raw('end_datetime')]);

        $incomplete = DB::table('event_schedules')
            ->whereNull('setup_start_datetime')
            ->orWhereNull('teardown_end_datetime')
            ->count();

        if ($incomplete > 0) {
            throw new \RuntimeException(
                "{$incomplete} event schedule row(s) have no start or end time to backfill setup/teardown from. "
                . 'Fix or delete them, then run the migration again.'
            );
        }

        Schema::table('event_schedules', function (Blueprint $table) {
            $table->dateTime('setup_start_datetime')->nullable(false)->change();
            $table->dateTime('teardown_end_datetime')->nullable(false)->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('event_schedules', function (Blueprint $table) {
            $table->dateTime('setup_start_datetime')->nullable()->change();
            $table->dateTime('teardown_end_datetime')->nullable()->change();
        });
    }
};
