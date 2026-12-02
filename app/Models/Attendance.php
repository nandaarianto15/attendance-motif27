<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Attendance extends Model
{
    protected $fillable = [
        'roadshow_event_id',
        'team_id',
        'submitted_by',
        'attendance_date',
        'area',
        'location_name',
        'district',
        'personnel_name',
        'check_in_at',
        'check_in_lat',
        'check_in_lng',
        'check_in_distance_meters',
        'check_in_photo',
        'check_in_ip',
        'check_in_user_agent',
        'check_out_at',
        'check_out_lat',
        'check_out_lng',
        'check_out_distance_meters',
        'check_out_photo',
        'check_out_ip',
        'check_out_user_agent',
        'client_reported_at',
        'time_drift_seconds',
        'status',
        'notes',
    ];

    protected $appends = ['check_in_photo_url', 'check_out_photo_url'];

    protected function casts(): array
    {
        return [
            'attendance_date' => 'date:Y-m-d',
            'check_in_at' => 'datetime',
            'check_out_at' => 'datetime',
            'client_reported_at' => 'datetime',
            'check_in_lat' => 'float',
            'check_in_lng' => 'float',
            'check_out_lat' => 'float',
            'check_out_lng' => 'float',
        ];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(RoadshowEvent::class, 'roadshow_event_id');
    }

    public function team(): BelongsTo
    {
        return $this->belongsTo(Team::class);
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function members(): HasMany
    {
        return $this->hasMany(AttendanceMember::class);
    }

    public function getCheckInPhotoUrlAttribute(): ?string
    {
        return $this->check_in_photo ? asset('storage/' . $this->check_in_photo) : null;
    }

    public function getCheckOutPhotoUrlAttribute(): ?string
    {
        return $this->check_out_photo ? asset('storage/' . $this->check_out_photo) : null;
    }
}
