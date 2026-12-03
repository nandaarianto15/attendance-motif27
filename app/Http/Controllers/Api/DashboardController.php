<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityReport;
use App\Models\Attendance;
use App\Models\RoadshowEvent;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $today = Carbon::today();

        $eventsQuery = RoadshowEvent::query();
        $this->scopeEventsForUser($eventsQuery, $user);

        $totalEvents = (clone $eventsQuery)->count();
        $upcomingEventsCount = (clone $eventsQuery)
            ->whereIn('status', ['scheduled', 'ongoing'])
            ->whereDate('event_date', '>=', $today)
            ->count();
        $completedEventsCount = (clone $eventsQuery)->where('status', 'completed')->count();
        $incompleteEventsCount = (clone $eventsQuery)
            ->whereIn('status', ['scheduled', 'ongoing'])
            ->get()
            ->filter(fn ($e) => ! $e->is_complete)
            ->count();

        $eventIds = (clone $eventsQuery)->pluck('id');
        $attendanceCount = Attendance::whereIn('roadshow_event_id', $eventIds)->count();
        $completedAttendanceCount = Attendance::whereIn('roadshow_event_id', $eventIds)
            ->where('status', 'completed')
            ->count();
        $reportCount = ActivityReport::whereIn('roadshow_event_id', $eventIds)->count();

        $upcomingEvents = (clone $eventsQuery)
            ->with(['team', 'dealerRecord', 'personnel'])
            ->whereIn('status', ['scheduled', 'ongoing'])
            ->whereDate('event_date', '>=', $today)
            ->orderBy('event_date')
            ->limit(6)
            ->get();

        // Performance summary based on period filter (daily, weekly, monthly, custom)
        $period = $request->string('period')->toString() ?: 'monthly';
        if (! in_array($period, ['daily', 'weekly', 'monthly', 'custom'], true)) {
            $period = 'monthly';
        }
        $dateFromParam = $request->string('date_from')->toString() ?: null;
        $dateToParam = $request->string('date_to')->toString() ?: null;

        [$performance, $performanceMeta] = $this->buildPerformanceSeries(
            $eventIds,
            $today,
            $period,
            $dateFromParam,
            $dateToParam
        );

        // Recent activities (attendances + reports)
        $recentAttendances = Attendance::with(['event', 'submitter'])
            ->whereIn('roadshow_event_id', $eventIds)
            ->latest('updated_at')
            ->limit(5)
            ->get()
            ->map(fn ($a) => [
                'id' => 'att-'.$a->id,
                'kind' => 'attendance',
                'title' => $a->status === 'completed' ? 'Check-Out Absensi' : 'Check-In Absensi',
                'subtitle' => ($a->event?->name ?? $a->location_name).' • '.$a->personnel_name,
                'timestamp' => $a->updated_at?->toIso8601String(),
                'status' => $a->status,
            ]);

        $recentReports = ActivityReport::with(['event', 'submitter'])
            ->whereIn('roadshow_event_id', $eventIds)
            ->latest('updated_at')
            ->limit(5)
            ->get()
            ->map(fn ($r) => [
                'id' => 'rep-'.$r->id,
                'kind' => 'report',
                'title' => 'Laporan Motif27',
                'subtitle' => $r->event_name.' • '.($r->submitter?->name ?? '-'),
                'timestamp' => $r->updated_at?->toIso8601String(),
                'status' => $r->status,
            ]);

        $recentActivities = $recentAttendances
            ->concat($recentReports)
            ->sortByDesc('timestamp')
            ->values()
            ->take(8);

        // Calendar events for current & next month
        $calendarEvents = (clone $eventsQuery)
            ->with(['team', 'dealerRecord'])
            ->whereDate('event_date', '>=', $today->copy()->startOfMonth()->subMonth())
            ->whereDate('event_date', '<=', $today->copy()->endOfMonth()->addMonths(2))
            ->orderBy('event_date')
            ->get(['id', 'event_code', 'name', 'event_date', 'start_time', 'end_time', 'area', 'location_name', 'dealer', 'dealer_id', 'status', 'team_id']);

        // Member personal attendance & report summary (weekly, monthly, yearly)
        $statPeriod = $request->string('stat_period')->toString() ?: 'monthly';
        if (! in_array($statPeriod, ['weekly', 'monthly', 'yearly'], true)) {
            $statPeriod = 'monthly';
        }
        $memberSummary = $this->buildMemberSummary($user, $today, $statPeriod);

        return response()->json([
            'stats' => [
                'total_events' => $totalEvents,
                'upcoming_events' => $upcomingEventsCount,
                'completed_events' => $completedEventsCount,
                'incomplete_events' => $incompleteEventsCount,
                'total_attendances' => $attendanceCount,
                'completed_attendances' => $completedAttendanceCount,
                'total_reports' => $reportCount,
                'report_completion_rate' => $totalEvents > 0 ? round(($reportCount / $totalEvents) * 100) : 0,
            ],
            'upcoming_events' => $upcomingEvents,
            'performance' => $performance,
            'performance_meta' => $performanceMeta,
            'recent_activities' => $recentActivities,
            'calendar_events' => $calendarEvents,
            'member_summary' => $memberSummary,
        ]);
    }

    /**
     * Aggregate all 8 Motif27 performance metrics from ActivityReport by date/period.
     */
    private function buildPerformanceSeries(
        $eventIds,
        Carbon $today,
        string $period,
        ?string $dateFromParam,
        ?string $dateToParam
    ): array {
        $granularity = $period;

        if ($period === 'daily') {
            $startDate = $today->copy()->subDays(13)->startOfDay();
            $endDate = $today->copy()->endOfDay();
        } elseif ($period === 'weekly') {
            $startDate = $today->copy()->subWeeks(7)->startOfWeek();
            $endDate = $today->copy()->endOfWeek();
        } elseif ($period === 'custom') {
            try {
                $startDate = $dateFromParam ? Carbon::parse($dateFromParam)->startOfDay() : $today->copy()->subDays(29)->startOfDay();
                $endDate = $dateToParam ? Carbon::parse($dateToParam)->endOfDay() : $today->copy()->endOfDay();
            } catch (\Throwable) {
                $startDate = $today->copy()->subDays(29)->startOfDay();
                $endDate = $today->copy()->endOfDay();
            }
            if ($startDate->gt($endDate)) {
                [$startDate, $endDate] = [$endDate->copy()->startOfDay(), $startDate->copy()->endOfDay()];
            }
            $spanDays = $startDate->diffInDays($endDate) + 1;
            $granularity = $spanDays <= 31 ? 'daily' : ($spanDays <= 120 ? 'weekly' : 'monthly');
        } else {
            $granularity = 'monthly';
            $startDate = $today->copy()->subMonths(5)->startOfMonth();
            $endDate = $today->copy()->endOfMonth();
        }

        $reports = ActivityReport::whereIn('roadshow_event_id', $eventIds)
            ->whereDate('report_date', '>=', $startDate->toDateString())
            ->whereDate('report_date', '<=', $endDate->toDateString())
            ->get();

        $buckets = [];
        $cursor = $startDate->copy();

        if ($granularity === 'daily') {
            while ($cursor->lte($endDate)) {
                $key = $cursor->toDateString();
                $buckets[$key] = [
                    'key' => $key,
                    'label' => $cursor->format('d M'),
                    'full_label' => $cursor->translatedFormat('d M Y'),
                ];
                $cursor->addDay();
            }
        } elseif ($granularity === 'weekly') {
            $cursor = $startDate->copy()->startOfWeek();
            while ($cursor->lte($endDate)) {
                $weekEnd = $cursor->copy()->endOfWeek();
                $key = $cursor->toDateString();
                $buckets[$key] = [
                    'key' => $key,
                    'label' => $cursor->format('d/m'),
                    'full_label' => $cursor->format('d M').' - '.$weekEnd->format('d M Y'),
                ];
                $cursor->addWeek();
            }
        } else {
            $cursor = $startDate->copy()->startOfMonth();
            while ($cursor->lte($endDate)) {
                $key = $cursor->format('Y-m');
                $buckets[$key] = [
                    'key' => $key,
                    'label' => $cursor->format('M Y'),
                    'full_label' => $cursor->translatedFormat('F Y'),
                ];
                $cursor->addMonth();
            }
        }

        $grouped = [];
        foreach ($reports as $report) {
            $rDate = Carbon::parse($report->report_date);
            $bKey = match ($granularity) {
                'daily' => $rDate->toDateString(),
                'weekly' => $rDate->copy()->startOfWeek()->toDateString(),
                default => $rDate->format('Y-m'),
            };
            $grouped[$bKey][] = $report;
        }

        $toInt = fn ($val): int => is_numeric($val) ? (int) $val : 0;

        $series = [];
        foreach ($buckets as $key => $meta) {
            $items = collect($grouped[$key] ?? []);
            $series[] = [
                'period' => $meta['label'],
                'full_period' => $meta['full_label'],
                'month' => $meta['label'],
                'visitors' => $items->sum(fn ($r) => $toInt($r->visitors_count)),
                'motorkux' => $items->sum(fn ($r) => $toInt($r->motorkux_downloads)),
                'service' => $items->sum(fn ($r) => $toInt($r->service_count)),
                'hot_prospect' => $items->sum(fn ($r) => $toInt($r->hot_prospect)),
                'deals' => $items->sum(fn ($r) => $toInt($r->deal_on_spot)),
                'sales' => $items->sum(fn ($r) => $toInt($r->sales_count)),
                'qr_scans' => $items->sum(fn ($r) => $toInt($r->qr_scan_count)),
                'test_rides' => $items->sum(fn ($r) => $toInt($r->test_ride_count)),
            ];
        }

        return [
            $series,
            [
                'period' => $period,
                'granularity' => $granularity,
                'date_from' => $startDate->toDateString(),
                'date_to' => $endDate->toDateString(),
                'has_data' => $reports->isNotEmpty(),
            ],
        ];
    }

    private function scopeEventsForUser($query, $user): void
    {
        $role = $user->role?->name;
        if (in_array($role, ['super_admin', 'admin'], true)) {
            return;
        }

        // PIC or Member sees events for their teams or where they are assigned
        $query->where(function ($q) use ($user) {
            $q->whereHas('team', fn ($t) => $t->where('pic_user_id', $user->id))
                ->orWhereHas('team.members', fn ($m) => $m->where('user_id', $user->id))
                ->orWhereHas('personnel', fn ($p) => $p->where('user_id', $user->id));
        });
    }

    private function buildMemberSummary($user, Carbon $today, string $statPeriod): array
    {
        $start = match ($statPeriod) {
            'weekly' => $today->copy()->startOfWeek(),
            'yearly' => $today->copy()->startOfYear(),
            default => $today->copy()->startOfMonth(),
        };

        $attendances = Attendance::with(['event:id,name,event_code,event_date,start_time,end_time,location_name,area'])
            ->where('submitted_by', $user->id)
            ->whereDate('attendance_date', '>=', $start->toDateString())
            ->whereDate('attendance_date', '<=', $today->toDateString())
            ->orderByDesc('attendance_date')
            ->get();

        $currentAttendance = Attendance::with(['event:id,name,event_code,event_date,start_time,end_time,location_name,area'])
            ->where('submitted_by', $user->id)
            ->where('status', 'checked_in')
            ->latest('check_in_at')
            ->first();

        $teams = $user->teamMemberships()
            ->where('is_active', true)
            ->with('team:id,name,area')
            ->get()
            ->pluck('team')
            ->filter()
            ->unique('id')
            ->values();

        $presentCount = $attendances->count();
        $lateCount = 0;

        foreach ($attendances as $att) {
            if ($att->check_in_at && $att->event?->start_time && $att->event?->event_date) {
                $scheduledStart = Carbon::parse($att->event->event_date->format('Y-m-d').' '.$att->event->start_time);
                if ($scheduledStart->diffInMinutes($att->check_in_at, false) > 15) {
                    $lateCount++;
                }
            }
        }

        $recentAttendances = Attendance::with(['event:id,name,event_code,location_name,area'])
            ->where('submitted_by', $user->id)
            ->latest('attendance_date')
            ->latest('id')
            ->limit(5)
            ->get();

        $recentReports = ActivityReport::with(['event:id,name,event_code'])
            ->where('submitted_by', $user->id)
            ->latest('report_date')
            ->latest('id')
            ->limit(5)
            ->get();

        return [
            'stat_period' => $statPeriod,
            'present_count' => $presentCount,
            'late_count' => $lateCount,
            'current_attendance' => $currentAttendance,
            'teams' => $teams,
            'recent_attendances' => $recentAttendances,
            'recent_reports' => $recentReports,
        ];
    }
}
