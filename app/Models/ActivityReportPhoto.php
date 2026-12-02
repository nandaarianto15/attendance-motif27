<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ActivityReportPhoto extends Model
{
    protected $fillable = [
        'activity_report_id',
        'photo_path',
        'caption',
        'taken_at',
    ];

    protected $appends = ['photo_url'];

    protected function casts(): array
    {
        return [
            'taken_at' => 'datetime',
        ];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(ActivityReport::class, 'activity_report_id');
    }

    public function getPhotoUrlAttribute(): string
    {
        return asset('storage/' . $this->photo_path);
    }
}
