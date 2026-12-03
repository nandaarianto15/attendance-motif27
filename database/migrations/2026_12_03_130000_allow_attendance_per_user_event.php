<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->dropForeign(['roadshow_event_id']);
        });

        Schema::table('attendances', function (Blueprint $table) {
            $table->dropUnique('attendances_roadshow_event_id_team_id_unique');
            $table->unique(['roadshow_event_id', 'submitted_by']);
        });

        Schema::table('attendances', function (Blueprint $table) {
            $table->foreign('roadshow_event_id')
                ->references('id')
                ->on('roadshow_events')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->dropForeign(['roadshow_event_id']);
        });

        Schema::table('attendances', function (Blueprint $table) {
            $table->dropUnique('attendances_roadshow_event_id_submitted_by_unique');
            $table->unique(['roadshow_event_id', 'team_id']);
        });

        Schema::table('attendances', function (Blueprint $table) {
            $table->foreign('roadshow_event_id')
                ->references('id')
                ->on('roadshow_events')
                ->cascadeOnDelete();
        });
    }
};
