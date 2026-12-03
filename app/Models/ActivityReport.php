<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ActivityReport extends Model
{
    protected $fillable = [
        'roadshow_event_id',
        'attendance_id',
        'submitted_by',
        'event_name',
        'report_date',
        'location_name',
        'area',
        'dealer_id',
        'dealer',
        'district',
        'regency',
        'mechanics_count',
        'visitors_count',
        'motorkux_downloads',
        'service_count',
        'hot_prospect',
        'deal_on_spot',
        'sales_count',
        'qr_scan_count',
        'test_ride_count',
        'display_products',
        'player_name',
        'player_phone',
        'singer_name',
        'singer_phone',
        'check_in_time',
        'check_out_time',
        'notes',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'report_date' => 'date:Y-m-d',
            'display_products' => 'array',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(RoadshowEvent::class, 'roadshow_event_id');
    }

    public function dealerRecord(): BelongsTo
    {
        return $this->belongsTo(Dealer::class, 'dealer_id');
    }

    public function attendance(): BelongsTo
    {
        return $this->belongsTo(Attendance::class);
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function photos(): HasMany
    {
        return $this->hasMany(ActivityReportPhoto::class);
    }
}
