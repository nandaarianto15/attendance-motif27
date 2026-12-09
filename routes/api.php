<?php

use App\Http\Controllers\Api\ActivityReportController;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DealerController;
use App\Http\Controllers\Api\EventController;
use App\Http\Controllers\Api\MonitoringController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\RegionController;
use App\Http\Controllers\Api\TeamController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

Route::post('/auth/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/auth/change-password', [AuthController::class, 'changePassword']);

    Route::get('/dashboard', [DashboardController::class, 'index'])->middleware('permission:dashboard.view');

    // Indonesian Regions & Geocoding
    Route::get('/regions/provinces', [RegionController::class, 'provinces']);
    Route::get('/regions/regencies/{provinceId}', [RegionController::class, 'regencies']);
    Route::get('/regions/districts/{regencyId}', [RegionController::class, 'districts']);
    Route::get('/regions/villages/{districtId}', [RegionController::class, 'villages']);
    Route::get('/regions/search', [RegionController::class, 'search']);
    Route::get('/regions/geocode', [RegionController::class, 'geocode']);
    Route::get('/regions/reverse-geocode', [RegionController::class, 'reverseGeocode']);

    // Dealers
    Route::get('/dealers', [DealerController::class, 'index'])->middleware('permission:events.view');
    Route::post('/dealers', [DealerController::class, 'store'])->middleware('permission:events.create');
    Route::get('/dealers/{dealer}', [DealerController::class, 'show'])->middleware('permission:events.view');
    Route::put('/dealers/{dealer}', [DealerController::class, 'update'])->middleware('permission:events.update');
    Route::delete('/dealers/{dealer}', [DealerController::class, 'destroy'])->middleware('permission:events.delete');

    // Roadshow Events
    Route::get('/events', [EventController::class, 'index'])->middleware('permission:events.view');
    Route::post('/events', [EventController::class, 'store'])->middleware('permission:events.create');
    Route::get('/events/{event}', [EventController::class, 'show'])->middleware('permission:events.view');
    Route::get('/events/{event}/attendance-status', [EventController::class, 'attendanceStatus'])->middleware('permission:attendance.view');
    Route::put('/events/{event}', [EventController::class, 'update'])->middleware('permission:events.update');
    Route::delete('/events/{event}', [EventController::class, 'destroy'])->middleware('permission:events.delete');
    Route::post('/events/reminders/run', [EventController::class, 'triggerReminders'])->middleware('permission:events.create');

    // Teams & Members
    Route::get('/teams', [TeamController::class, 'index'])->middleware('permission:teams.view');
    Route::get('/teams/available-users', [TeamController::class, 'availableUsers'])->middleware('permission:teams.view');
    Route::post('/teams/quick-register-member', [TeamController::class, 'quickRegisterMember'])->middleware('permission:teams.view');
    Route::post('/teams', [TeamController::class, 'store'])->middleware('permission:teams.manage');
    Route::get('/teams/{team}', [TeamController::class, 'show'])->middleware('permission:teams.view');
    Route::get('/teams/{team}/history', [TeamController::class, 'history'])->middleware('permission:teams.view');
    Route::put('/teams/{team}', [TeamController::class, 'update'])->middleware('permission:teams.manage');
    Route::delete('/teams/{team}', [TeamController::class, 'destroy'])->middleware('permission:teams.manage');
    Route::post('/teams/{team}/members', [TeamController::class, 'addMember'])->middleware('permission:teams.view');
    Route::delete('/teams/{team}/members/{member}', [TeamController::class, 'removeMember'])->middleware('permission:teams.view');

    // Attendance
    Route::get('/attendances', [AttendanceController::class, 'index'])->middleware('permission:attendance.view');
    Route::get('/attendances/current', [AttendanceController::class, 'current'])->middleware('permission:attendance.view');
    Route::get('/attendances/{attendance}', [AttendanceController::class, 'show'])->middleware('permission:attendance.view');
    Route::post('/attendances/check-in', [AttendanceController::class, 'checkIn'])->middleware('permission:attendance.submit');
    Route::post('/attendances/{attendance}/check-out', [AttendanceController::class, 'checkOut'])->middleware('permission:attendance.submit');

    // Activity Reports (Motif27)
    Route::get('/reports', [ActivityReportController::class, 'index'])->middleware('permission:reports.view');
    Route::post('/reports', [ActivityReportController::class, 'store'])->middleware('permission:reports.create');
    Route::get('/reports/{report}', [ActivityReportController::class, 'show'])->middleware('permission:reports.view');
    Route::post('/reports/{report}', [ActivityReportController::class, 'update'])->middleware('permission:reports.update');
    Route::put('/reports/{report}', [ActivityReportController::class, 'update'])->middleware('permission:reports.update');
    Route::delete('/reports/{report}', [ActivityReportController::class, 'destroy'])->middleware('permission:reports.delete');
    Route::get('/reports/{report}/export/pdf', [ActivityReportController::class, 'exportPdf'])->middleware('permission:reports.export');
    Route::get('/reports/{report}/export/excel', [ActivityReportController::class, 'exportExcel'])->middleware('permission:reports.export');

    // Monitoring & Recap
    Route::get('/monitoring', [MonitoringController::class, 'index'])->middleware('permission:reports.view');
    Route::get('/monitoring/export/pdf', [MonitoringController::class, 'exportPdf'])->middleware('permission:reports.export');
    Route::get('/monitoring/export/excel', [MonitoringController::class, 'exportExcel'])->middleware('permission:reports.export');

    // Notifications
    Route::get('/notifications', [NotificationController::class, 'index'])->middleware('permission:notifications.view');
    Route::post('/notifications/{notification}/read', [NotificationController::class, 'markRead'])->middleware('permission:notifications.view');
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead'])->middleware('permission:notifications.view');
    Route::post('/notifications/run-reminders', [NotificationController::class, 'runReminders'])->middleware('permission:events.create');

    // Users & RBAC (Super Admin)
    Route::get('/users', [UserController::class, 'index'])->middleware('permission:users.manage');
    Route::post('/users', [UserController::class, 'store'])->middleware('permission:users.manage');
    Route::put('/users/{user}', [UserController::class, 'update'])->middleware('permission:users.manage');
    Route::delete('/users/{user}', [UserController::class, 'destroy'])->middleware('permission:users.manage');
});
