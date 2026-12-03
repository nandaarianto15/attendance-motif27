<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class RoadshowEvent extends Model
{
    protected $fillable = [
        'event_code',
        'name',
        'event_date',
        'start_time',
        'end_time',
        'team_id',
        'dealer_id',
        'custom_team_name',
        'dealer',
        'area',
        'province',
        'province_id',
        'location_name',
        'district',
        'district_id',
        'village',
        'village_id',
        'regency',
        'regency_id',
        'address',
        'latitude',
        'longitude',
        'status',
        'notes',
        'reminder_h7_sent_at',
        'reminder_h3_sent_at',
        'reminder_h1_sent_at',
        'reminder_h0_sent_at',
        'incomplete_notified_at',
        'created_by',
    ];

    protected $appends = ['team_display_name', 'missing_fields', 'is_complete'];

    protected function casts(): array
    {
        return [
            'event_date' => 'date:Y-m-d',
            'latitude' => 'float',
            'longitude' => 'float',
            'reminder_h7_sent_at' => 'datetime',
            'reminder_h3_sent_at' => 'datetime',
            'reminder_h1_sent_at' => 'datetime',
            'reminder_h0_sent_at' => 'datetime',
            'incomplete_notified_at' => 'datetime',
        ];
    }

    public function team(): BelongsTo
    {
        return $this->belongsTo(Team::class);
    }

    public function dealerRecord(): BelongsTo
    {
        return $this->belongsTo(Dealer::class, 'dealer_id');
    }

    public function assignmentLogs(): HasMany
    {
        return $this->hasMany(EventAssignmentLog::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function personnel(): HasMany
    {
        return $this->hasMany(EventPersonnel::class);
    }

    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class);
    }

    public function activityReport(): HasOne
    {
        return $this->hasOne(ActivityReport::class);
    }

    public function getTeamDisplayNameAttribute(): string
    {
        return $this->custom_team_name ?: ($this->team?->name ?? 'Belum Ditentukan');
    }

    public function getMissingFieldsAttribute(): array
    {
        $missing = [];
        if (!$this->team_id) {
            $missing[] = 'Team';
        }
        if (!$this->dealer_id && !$this->dealer) {
            $missing[] = 'Dealer';
        }
        if (!$this->province || !$this->regency || !$this->district || !$this->village) {
            $missing[] = 'Alamat Event';
        }
        if ($this->latitude === null || $this->longitude === null) {
            $missing[] = 'Koordinat GPS';
        }
        if (!$this->start_time) {
            $missing[] = 'Jam Acara';
        }
        if ($this->relationLoaded('personnel') ? $this->personnel->isEmpty() : !$this->personnel()->exists()) {
            $missing[] = 'Personil';
        }

        return $missing;
    }

    public function getIsCompleteAttribute(): bool
    {
        return count($this->missing_fields) === 0;
    }
}
