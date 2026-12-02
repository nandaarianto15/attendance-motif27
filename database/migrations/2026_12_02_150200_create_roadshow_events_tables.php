<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roadshow_events', function (Blueprint $table) {
            $table->id();
            $table->string('event_code', 30)->unique();
            $table->string('name');
            $table->date('event_date');
            $table->time('start_time')->nullable();
            $table->time('end_time')->nullable();
            $table->foreignId('team_id')->nullable()->constrained('teams')->nullOnDelete();
            $table->string('custom_team_name')->nullable();
            $table->string('dealer')->nullable();
            $table->string('area', 120);
            $table->string('location_name');
            $table->string('district', 120)->nullable(); // Kecamatan
            $table->string('regency', 120)->nullable();  // Kabupaten / Kota
            $table->text('address')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->enum('status', ['scheduled', 'ongoing', 'completed', 'cancelled'])->default('scheduled');
            $table->text('notes')->nullable();
            $table->timestamp('reminder_h7_sent_at')->nullable();
            $table->timestamp('reminder_h3_sent_at')->nullable();
            $table->timestamp('reminder_h1_sent_at')->nullable();
            $table->timestamp('reminder_h0_sent_at')->nullable();
            $table->timestamp('incomplete_notified_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['event_date', 'status']);
            $table->index(['area', 'team_id']);
        });

        Schema::create('event_personnel', function (Blueprint $table) {
            $table->id();
            $table->foreignId('roadshow_event_id')->constrained('roadshow_events')->cascadeOnDelete();
            $table->foreignId('team_member_id')->nullable()->constrained('team_members')->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name');
            $table->string('role', 50); // PIC, Sales, Mekanik, Player, Singer, Crew
            $table->string('phone', 30)->nullable();
            $table->timestamps();

            $table->index(['roadshow_event_id', 'role']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_personnel');
        Schema::dropIfExists('roadshow_events');
    }
};
