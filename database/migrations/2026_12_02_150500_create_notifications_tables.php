<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('app_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('roadshow_event_id')->nullable()->constrained('roadshow_events')->cascadeOnDelete();
            $table->string('type', 50); // reminder_h7, reminder_h3, reminder_h1, reminder_h0, incomplete_event, attendance_submitted, report_submitted
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'read_at']);
        });

        Schema::create('whatsapp_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('roadshow_event_id')->nullable()->constrained('roadshow_events')->nullOnDelete();
            $table->string('recipient_name')->nullable();
            $table->string('recipient_phone', 30);
            $table->text('message');
            $table->string('type', 50);
            $table->enum('status', ['queued', 'sent', 'failed', 'disabled'])->default('disabled');
            $table->text('provider_response')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_logs');
        Schema::dropIfExists('app_notifications');
    }
};
