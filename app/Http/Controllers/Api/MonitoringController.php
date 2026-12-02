<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RoadshowEvent;
use App\Services\ExportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MonitoringController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $events = $this->filteredEvents($request)->get();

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
        ]);
    }

    public function exportPdf(Request $request, ExportService $exportService)
    {
        $events = $this->filteredEvents($request)->get();
        return $exportService->exportRecapPdf($events, $request->all());
    }

    public function exportExcel(Request $request, ExportService $exportService)
    {
        $events = $this->filteredEvents($request)->get();
        return $exportService->exportRecapExcel($events);
    }

    private function filteredEvents(Request $request)
    {
        $query = RoadshowEvent::with(['team', 'attendances', 'activityReport']);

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
        if ($dealer = $request->string('dealer')->toString()) {
            $query->where('dealer', 'like', "%{$dealer}%");
        }
        if ($eventId = $request->integer('event_id')) {
            $query->where('id', $eventId);
        }

        return $query->orderByDesc('event_date');
    }
}
