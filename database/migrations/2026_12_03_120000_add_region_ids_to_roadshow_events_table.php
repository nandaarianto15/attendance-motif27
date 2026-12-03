<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('roadshow_events', function (Blueprint $table) {
            if (!Schema::hasColumn('roadshow_events', 'province_id')) {
                $table->string('province_id', 20)->nullable()->after('province');
            }
            if (!Schema::hasColumn('roadshow_events', 'regency_id')) {
                $table->string('regency_id', 20)->nullable()->after('regency');
            }
            if (!Schema::hasColumn('roadshow_events', 'district_id')) {
                $table->string('district_id', 20)->nullable()->after('district');
            }
            if (!Schema::hasColumn('roadshow_events', 'village_id')) {
                $table->string('village_id', 20)->nullable()->after('village');
            }
        });
    }

    public function down(): void
    {
        Schema::table('roadshow_events', function (Blueprint $table) {
            $table->dropColumn(['province_id', 'regency_id', 'district_id', 'village_id']);
        });
    }
};
