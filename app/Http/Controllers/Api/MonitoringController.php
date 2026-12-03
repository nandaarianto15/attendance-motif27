<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RoadshowEvent;
use App\Services\ExportService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MonitoringController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        if ($request->user()->role?->name === 'member') {
            return response()->json(['message' => 'Member tidak memiliki akses ke monitoring absensi team.'], 403);
        }

        $events = $this->filteredEvents($request)->get();
        $personnelFilter = mb_strtolower(trim($request->string('personnel')->toString()));

        $totalAssigned = 0;
        $totalPresent = 0;
        $totalLate = 0;

        $attendanceRecap = $events->map(function ($event) use (&$totalAssigned, &$totalPresent, &$totalLate, $personnelFilter) {
            $att = $event->attendances->first();
            $assignedList = $event->personnel->isNotEmpty()
                ? $event->personnel->map(fn ($p) => ['name' => $p->name, 'role' => $p->role])
                : ($event->team?->members->map(fn ($m) => ['name' => $m->name, 'role' => $m->role_in_team]) ?? collect());

            if ($personnelFilter !== '') {
                $assignedList = $assignedList->filter(fn ($m) => str_contains(mb_strtolower($m['name']), $personnelFilter));
            }

            $presentNames = collect();
            if ($att) {
                foreach ($att->members as $am) {
                    $presentNames->push(mb_strtolower(trim($am->name)));
                }
            }

            $presentMembers = $assignedList->filter(fn ($m) => $presentNames->contains(mb_strtolower(trim($m['name']))))->values();
            $absentMembers = $assignedList->reject(fn ($m) => $presentNames->contains(mb_strtolower(trim($m['name']))))->values();

            $assignedCount = $assignedList->count();
            $presentCount = $presentMembers->count();
            $absentCount = $absentMembers->count();

            $totalAssigned += $assignedCount;
            $totalPresent += $presentCount;

            $isLate = false;
            $lateMinutes = 0;
            if ($att && $att->check_in_at && $event->start_time) {
                $scheduledStart = Carbon::parse($event->event_date->format('Y-m-d').' '.$event->start_time);
                $diff = $scheduledStart->diffInMinutes($att->check_in_at, false);
                if ($diff > 15) {
                    $isLate = true;
                    $lateMinutes = (int) $diff;
                    $totalLate++;
                }
            }

            return [
                'event_id' => $event->id,
                'event_code' => $event->event_code,
                'event_name' => $event->name,
                'event_date' => $event->event_date?->format('Y-m-d'),
                'start_time' => $event->start_time,
                'team_name' => $event->team_display_name,
                'dealer_name' => $event->dealerRecord?->name ?? $event->dealer ?? '-',
                'area' => $event->area,
                'location_name' => $event->location_name,
                'assigned_count' => $assignedCount,
                'present_count' => $presentCount,
                'absent_count' => $absentCount,
                'attendance_percentage' => $assignedCount > 0 ? round(($presentCount / $assignedCount) * 100) : 0,
                'present_members' => $presentMembers,
                'absent_members' => $absentMembers,
                'attendance_status' => $att?->status ?? 'absent',
                'personnel_name' => $att?->personnel_name,
                'check_in_at' => $att?->check_in_at?->toIso8601String(),
                'check_out_at' => $att?->check_out_at?->toIso8601String(),
                'check_in_photo_url' => $att?->check_in_photo_url,
                'check_out_photo_url' => $att?->check_out_photo_url,
                'is_late' => $isLate,
                'late_minutes' => $lateMinutes,
            ];
        })->values();

        $summary = [
            'total_events' => $events->count(),
            'completed_events' => $events->where('status', 'completed')->count(),
            'with_attendance' => $events->filter(fn ($e) => $e->attendances->isNotEmpty())->count(),
            'with_completed_attendance' => $events->filter(fn ($e) => $e->attendances->where('status', 'completed')->isNotEmpty())->count(),
            'with_report' => $events->filter(fn ($e) => $e->activityReport !== null)->count(),
            'total_visitors' => $events->sum(fn ($e) => is_numeric($e->activityReport?->visitors_count) ? (int) $e->activityReport->visitors_count : 0),
            'total_hot_prospect' => $events->sum(fn ($e) => is_numeric($e->activityReport?->hot_prospect) ? (int) $e->activityReport->hot_prospect : 0),
            'total_deals' => $events->sum(fn ($e) => is_numeric($e->activityReport?->deal_on_spot) ? (int) $e->activityReport->deal_on_spot : 0),
            'total_motorkux' => $events->sum(fn ($e) => is_numeric($e->activityReport?->motorkux_downloads) ? (int) $e->activityReport->motorkux_downloads : 0),
            'total_test_ride' => $events->sum(fn ($e) => is_numeric($e->activityReport?->test_ride_count) ? (int) $e->activityReport->test_ride_count : 0),
            'total_assigned_personnel' => $totalAssigned,
            'total_present_personnel' => $totalPresent,
            'total_absent_personnel' => max(0, $totalAssigned - $totalPresent),
            'attendance_rate' => $totalAssigned > 0 ? round(($totalPresent / $totalAssigned) * 100) : 0,
            'total_late' => $totalLate,
        ];

        $byArea = $events->groupBy('area')->map(function ($group, $area) {
            return [
                'area' => $area,
                'events' => $group->count(),
                'attendances' => $group->filter(fn ($e) => $e->attendances->isNotEmpty())->count(),
                'reports' => $group->filter(fn ($e) => $e->activityReport !== null)->count(),
                'deals' => $group->sum(fn ($e) => is_numeric($e->activityReport?->deal_on_spot) ? (int) $e->activityReport->deal_on_spot : 0),
            ];
        })->values();

        return response()->json([
            'summary' => $summary,
            'by_area' => $byArea,
            'events' => $events,
            'attendance_recap' => $attendanceRecap,
        ]);
    }

    public function exportPdf(Request $request, ExportService $exportService)
    {
        if ($request->user()->role?->name === 'member') {
            return response()->json(['message' => 'Member tidak memiliki akses ke monitoring absensi team.'], 403);
        }

        $events = $this->filteredEvents($request)->get();

        return $exportService->exportRecapPdf($events, $request->all());
    }

    public function exportExcel(Request $request, ExportService $exportService)
    {
        if ($request->user()->role?->name === 'member') {
            return response()->json(['message' => 'Member tidak memiliki akses ke monitoring absensi team.'], 403);
        }

        $events = $this->filteredEvents($request)->get();

        return $exportService->exportRecapExcel($events);
    }

    private function filteredEvents(Request $request)
    {
        $user = $request->user();
        $query = RoadshowEvent::with([
            'team.members',
            'dealerRecord',
            'personnel',
            'attendances.members',
            'activityReport',
        ]);

        // RBAC scope: prevent cross-team / IDOR data leaks
        $roleName = $user->role?->name;
        if ($roleName === 'pic') {
            $query->where(function ($q) use ($user) {
                $q->whereHas('team', fn ($t) => $t->where('pic_user_id', $user->id))
                    ->orWhereHas('team.members', fn ($m) => $m->where('user_id', $user->id)->where('is_active', true))
                    ->orWhereHas('personnel', fn ($p) => $p->where('user_id', $user->id));
            });
        } elseif (! in_array($roleName, ['super_admin', 'admin'], true)) {
            $query->whereRaw('1 = 0');
        }

        if ($dateFrom = $request->string('date_from')->toString()) {
            $query->whereDate('event_date', '>=', $dateFrom);
        }
        if ($dateTo = $request->string('date_to')->toString()) {
            $query->whereDate('event_date', '<=', $dateTo);
        }
        if ($teamId = $request->integer('team_id')) {
            $query->where('team_id', $teamId);
        }
        if ($area = $request->string('area')->toString()) {
            $query->where('area', $area);
        }
        if ($dealerId = $request->integer('dealer_id')) {
            $query->where('dealer_id', $dealerId);
        }
        if ($dealer = $request->string('dealer')->toString()) {
            $query->where(function ($q) use ($dealer) {
                $q->where('dealer', 'like', "%{$dealer}%")
                    ->orWhereHas('dealerRecord', fn ($d) => $d->where('name', 'like', "%{$dealer}%"));
            });
        }
        if ($eventId = $request->integer('event_id')) {
            $query->where('id', $eventId);
        }
        if ($personnel = $request->string('personnel')->toString()) {
            $query->where(function ($q) use ($personnel) {
                $q->whereHas('personnel', fn ($p) => $p->where('name', 'like', "%{$personnel}%"))
                    ->orWhereHas('attendances', fn ($a) => $a->where('personnel_name', 'like', "%{$personnel}%"));
            });
        }

        return $query->orderByDesc('event_date');
    }
}
