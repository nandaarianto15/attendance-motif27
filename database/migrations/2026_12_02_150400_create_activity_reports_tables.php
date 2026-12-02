<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('activity_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('roadshow_event_id')->unique()->constrained('roadshow_events')->cascadeOnDelete();
            $table->foreignId('attendance_id')->nullable()->constrained('attendances')->nullOnDelete();
            $table->foreignId('submitted_by')->constrained('users')->cascadeOnDelete();
            $table->string('event_name');
            $table->date('report_date');
            $table->string('location_name');
            $table->string('area', 120);
            $table->string('dealer')->nullable();
            $table->string('district', 120)->nullable();
            $table->string('regency', 120)->nullable();
            $table->string('mechanics_count', 50)->default('-');
            $table->string('visitors_count', 50)->default('-');
            $table->string('motorkux_downloads', 50)->default('-');
            $table->string('service_count', 50)->default('-');
            $table->string('hot_prospect', 50)->default('-');
            $table->string('deal_on_spot', 50)->default('-');
            $table->string('sales_count', 50)->default('-');
            $table->string('qr_scan_count', 50)->default('-');
            $table->string('test_ride_count', 50)->default('-');
            $table->json('display_products')->nullable();
            $table->string('player_name')->nullable();
            $table->string('player_phone', 40)->nullable();
            $table->string('singer_name')->nullable();
            $table->string('singer_phone', 40)->nullable();
            $table->string('check_in_time', 30)->nullable();
            $table->string('check_out_time', 30)->nullable();
            $table->text('notes')->nullable();
            $table->enum('status', ['draft', 'submitted', 'verified'])->default('submitted');
            $table->timestamps();

            $table->index(['report_date', 'area']);
        });

        Schema::create('activity_report_photos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_report_id')->constrained('activity_reports')->cascadeOnDelete();
            $table->string('photo_path');
            $table->string('caption')->nullable();
            $table->timestamp('taken_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_report_photos');
        Schema::dropIfExists('activity_reports');
    }
};
