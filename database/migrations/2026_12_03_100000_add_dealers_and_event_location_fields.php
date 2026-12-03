<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('dealers', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->string('pic_name')->nullable();
            $table->string('contact_name')->nullable();
            $table->string('phone', 30)->nullable();
            $table->text('address')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('roadshow_events', function (Blueprint $table) {
            $table->foreignId('dealer_id')->nullable()->after('team_id')->constrained('dealers')->nullOnDelete();
            $table->string('province', 120)->nullable()->after('area');
            $table->string('village', 120)->nullable()->after('district'); // Kelurahan / Desa
        });

        Schema::table('activity_reports', function (Blueprint $table) {
            $table->foreignId('dealer_id')->nullable()->after('area')->constrained('dealers')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('activity_reports', function (Blueprint $table) {
            $table->dropForeign(['dealer_id']);
            $table->dropColumn('dealer_id');
        });

        Schema::table('roadshow_events', function (Blueprint $table) {
            $table->dropForeign(['dealer_id']);
            $table->dropColumn(['dealer_id', 'province', 'village']);
        });

        Schema::dropIfExists('dealers');
    }
};
