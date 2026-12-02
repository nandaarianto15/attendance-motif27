<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EventPersonnel extends Model
{
    protected $table = 'event_personnel';

    protected $fillable = [
        'roadshow_event_id',
        'team_member_id',
        'user_id',
        'name',
        'role',
        'phone',
    ];

    public function event(): BelongsTo
    {
        return $this->belongsTo(RoadshowEvent::class, 'roadshow_event_id');
    }

    public function teamMember(): BelongsTo
    {
        return $this->belongsTo(TeamMember::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
