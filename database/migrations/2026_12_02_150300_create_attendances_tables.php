<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('roadshow_event_id')->constrained('roadshow_events')->cascadeOnDelete();
            $table->foreignId('team_id')->nullable()->constrained('teams')->nullOnDelete();
            $table->foreignId('submitted_by')->constrained('users')->cascadeOnDelete();
            $table->date('attendance_date');
            $table->string('area', 120);
            $table->string('location_name');
            $table->string('district', 120)->nullable();
            $table->string('personnel_name');
            $table->timestamp('check_in_at')->nullable();
            $table->decimal('check_in_lat', 10, 7)->nullable();
            $table->decimal('check_in_lng', 10, 7)->nullable();
            $table->integer('check_in_distance_meters')->nullable();
            $table->string('check_in_photo')->nullable();
            $table->string('check_in_ip', 45)->nullable();
            $table->text('check_in_user_agent')->nullable();
            $table->timestamp('check_out_at')->nullable();
            $table->decimal('check_out_lat', 10, 7)->nullable();
            $table->decimal('check_out_lng', 10, 7)->nullable();
            $table->integer('check_out_distance_meters')->nullable();
            $table->string('check_out_photo')->nullable();
            $table->string('check_out_ip', 45)->nullable();
            $table->text('check_out_user_agent')->nullable();
            $table->timestamp('client_reported_at')->nullable();
            $table->integer('time_drift_seconds')->nullable();
            $table->enum('status', ['checked_in', 'completed'])->default('checked_in');
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['roadshow_event_id', 'team_id']);
            $table->index(['attendance_date', 'status']);
        });

        Schema::create('attendance_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('attendance_id')->constrained('attendances')->cascadeOnDelete();
            $table->foreignId('team_member_id')->nullable()->constrained('team_members')->nullOnDelete();
            $table->string('name');
            $table->string('role', 50)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_members');
        Schema::dropIfExists('attendances');
    }
};
