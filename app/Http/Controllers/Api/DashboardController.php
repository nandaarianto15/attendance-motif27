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
            ->filter(fn ($e) => !$e->is_complete)
            ->count();

        $eventIds = (clone $eventsQuery)->pluck('id');
        $attendanceCount = Attendance::whereIn('roadshow_event_id', $eventIds)->count();
        $completedAttendanceCount = Attendance::whereIn('roadshow_event_id', $eventIds)
            ->where('status', 'completed')
            ->count();
        $reportCount = ActivityReport::whereIn('roadshow_event_id', $eventIds)->count();

        $upcomingEvents = (clone $eventsQuery)
            ->with(['team', 'personnel', 'attendances'])
            ->whereIn('status', ['scheduled', 'ongoing'])
            ->whereDate('event_date', '>=', $today)
            ->orderBy('event_date')
            ->limit(6)
            ->get();

        // Monthly performance summary (last 6 months)
        $performance = [];
        for ($i = 5; $i >= 0; $i--) {
            $month = $today->copy()->subMonths($i);
            $monthReports = ActivityReport::whereIn('roadshow_event_id', $eventIds)
                ->whereYear('report_date', $month->year)
                ->whereMonth('report_date', $month->month)
                ->get();

            $monthEvents = (clone $eventsQuery)
                ->whereYear('event_date', $month->year)
                ->whereMonth('event_date', $month->month)
                ->count();

            $performance[] = [
                'month' => $month->format('M Y'),
                'events' => $monthEvents,
                'visitors' => $monthReports->sum(fn ($r) => is_numeric($r->visitors_count) ? (int) $r->visitors_count : 0),
                'hot_prospect' => $monthReports->sum(fn ($r) => is_numeric($r->hot_prospect) ? (int) $r->hot_prospect : 0),
                'deals' => $monthReports->sum(fn ($r) => is_numeric($r->deal_on_spot) ? (int) $r->deal_on_spot : 0),
                'motorkux' => $monthReports->sum(fn ($r) => is_numeric($r->motorkux_downloads) ? (int) $r->motorkux_downloads : 0),
            ];
        }

        // Recent activities (attendances + reports)
        $recentAttendances = Attendance::with(['event', 'submitter'])
            ->whereIn('roadshow_event_id', $eventIds)
            ->latest('updated_at')
            ->limit(5)
            ->get()
            ->map(fn ($a) => [
                'id' => 'att-' . $a->id,
                'kind' => 'attendance',
                'title' => $a->status === 'completed' ? 'Check-Out Absensi' : 'Check-In Absensi',
                'subtitle' => ($a->event?->name ?? $a->location_name) . ' • ' . $a->personnel_name,
                'timestamp' => $a->updated_at?->toIso8601String(),
                'status' => $a->status,
            ]);

        $recentReports = ActivityReport::with(['event', 'submitter'])
            ->whereIn('roadshow_event_id', $eventIds)
            ->latest('updated_at')
            ->limit(5)
            ->get()
            ->map(fn ($r) => [
                'id' => 'rep-' . $r->id,
                'kind' => 'report',
                'title' => 'Laporan Motif27',
                'subtitle' => $r->event_name . ' • ' . ($r->submitter?->name ?? '-'),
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
            ->with('team')
            ->whereDate('event_date', '>=', $today->copy()->startOfMonth()->subMonth())
            ->whereDate('event_date', '<=', $today->copy()->endOfMonth()->addMonths(2))
            ->orderBy('event_date')
            ->get(['id', 'event_code', 'name', 'event_date', 'start_time', 'area', 'location_name', 'status', 'team_id', 'custom_team_name']);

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
            'recent_activities' => $recentActivities,
            'calendar_events' => $calendarEvents,
        ]);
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
}
