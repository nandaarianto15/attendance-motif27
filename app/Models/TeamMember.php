<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TeamMember extends Model
{
    protected $fillable = [
        'team_id',
        'user_id',
        'name',
        'role_in_team',
        'phone',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function team(): BelongsTo
    {
        return $this->belongsTo(Team::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function eventAssignments(): HasMany
    {
        return $this->hasMany(EventPersonnel::class);
    }

    public function attendanceRecords(): HasMany
    {
        return $this->hasMany(AttendanceMember::class);
    }
}
