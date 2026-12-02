<?php

use App\Services\NotificationService;
use Illuminate\Support\Facades\Schedule;

Schedule::call(function () {
    app(NotificationService::class)->processEventReminders();
})->dailyAt('08:00')->name('roadshow-event-reminders');
