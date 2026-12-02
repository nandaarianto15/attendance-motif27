<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityReport;
use App\Models\ActivityReportPhoto;
use App\Models\Attendance;
use App\Models\RoadshowEvent;
use App\Models\User;
use App\Services\ExportService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class ActivityReportController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = ActivityReport::with(['event.team', 'attendance', 'submitter:id,name', 'photos']);

        if (!in_array($user->role?->name, ['super_admin', 'admin'], true)) {
            $query->where(function ($q) use ($user) {
                $q->where('submitted_by', $user->id)
                    ->orWhereHas('event.team', fn ($t) => $t->where('pic_user_id', $user->id))
                    ->orWhereHas('event.team.members', fn ($m) => $m->where('user_id', $user->id));
            });
        }

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('event_name', 'like', "%{$search}%")
                    ->orWhere('location_name', 'like', "%{$search}%")
                    ->orWhere('dealer', 'like', "%{$search}%")
                    ->orWhere('area', 'like', "%{$search}%");
            });
        }

        if ($area = $request->string('area')->toString()) {
            $query->where('area', $area);
        }

        if ($status = $request->string('status')->toString()) {
            $query->where('status', $status);
        }

        $perPage = min(max($request->integer('per_page', 12), 1), 100);

        return response()->json($query->latest('report_date')->latest('id')->paginate($perPage));
    }

    public function store(Request $request, NotificationService $notificationService): JsonResponse
    {
        $validated = $this->validateReport($request);

        $existing = ActivityReport::where('roadshow_event_id', $validated['roadshow_event_id'])->first();
        if ($existing) {
            return response()->json([
                'message' => 'Laporan untuk event ini sudah ada. Silakan edit laporan yang tersedia.',
            ], 409);
        }

        $report = DB::transaction(function () use ($request, $validated) {
            $event = RoadshowEvent::findOrFail($validated['roadshow_event_id']);
            $attendanceId = $validated['attendance_id']
                ?? Attendance::where('roadshow_event_id', $event->id)->value('id');

            $displayProducts = is_string($validated['display_products'] ?? null)
                ? json_decode($validated['display_products'], true)
                : ($validated['display_products'] ?? []);

            $report = ActivityReport::create([
                ...collect($validated)->except(['photos', 'display_products'])->toArray(),
                'attendance_id' => $attendanceId,
                'submitted_by' => $request->user()->id,
                'display_products' => $displayProducts,
            ]);

            $this->storePhotos($request, $report);

            return $report->load(['event.team', 'attendance', 'photos', 'submitter:id,name']);
        });

        $admins = User::whereHas('role', fn ($q) => $q->whereIn('name', ['super_admin', 'admin']))->get();
        $notificationService->notifyUsers(
            $admins,
            'report_submitted',
            "Laporan Baru: {$report->event_name}",
            "Laporan kegiatan Motif27 untuk {$report->event_name} telah disubmit oleh {$request->user()->name}.",
            $report->event
        );

        return response()->json([
            'message' => 'Laporan kegiatan Motif27 berhasil disimpan.',
            'data' => $report,
        ], 201);
    }

    public function show(ActivityReport $report): JsonResponse
    {
        $report->load(['event.team', 'attendance.members', 'photos', 'submitter:id,name,email']);

        return response()->json(['data' => $report]);
    }

    public function update(Request $request, ActivityReport $report): JsonResponse
    {
        $validated = $this->validateReport($request, $report->id);

        $report = DB::transaction(function () use ($request, $report, $validated) {
            $displayProducts = is_string($validated['display_products'] ?? null)
                ? json_decode($validated['display_products'], true)
                : ($validated['display_products'] ?? []);

            $report->update([
                ...collect($validated)->except(['photos', 'display_products', 'remove_photo_ids'])->toArray(),
                'display_products' => $displayProducts,
            ]);

            if (!empty($validated['remove_photo_ids'])) {
                $ids = is_string($validated['remove_photo_ids'])
                    ? json_decode($validated['remove_photo_ids'], true)
                    : $validated['remove_photo_ids'];

                if (is_array($ids)) {
                    $photosToRemove = ActivityReportPhoto::where('activity_report_id', $report->id)
                        ->whereIn('id', $ids)
                        ->get();
                    foreach ($photosToRemove as $p) {
                        Storage::disk('public')->delete($p->photo_path);
                        $p->delete();
                    }
                }
            }

            $this->storePhotos($request, $report);

            return $report->load(['event.team', 'attendance', 'photos', 'submitter:id,name']);
        });

        return response()->json([
            'message' => 'Laporan kegiatan berhasil diperbarui.',
            'data' => $report,
        ]);
    }

    public function destroy(ActivityReport $report): JsonResponse
    {
        foreach ($report->photos as $photo) {
            Storage::disk('public')->delete($photo->photo_path);
        }
        $report->delete();

        return response()->json(['message' => 'Laporan kegiatan berhasil dihapus.']);
    }

    public function exportPdf(ActivityReport $report, ExportService $exportService)
    {
        return $exportService->exportActivityReportPdf($report);
    }

    public function exportExcel(ActivityReport $report, ExportService $exportService)
    {
        return $exportService->exportActivityReportExcel($report);
    }

    private function validateReport(Request $request, ?int $ignoreId = null): array
    {
        return $request->validate([
            'roadshow_event_id' => ['required', 'exists:roadshow_events,id'],
            'attendance_id' => ['nullable', 'exists:attendances,id'],
            'event_name' => ['required', 'string', 'max:255'],
            'report_date' => ['required', 'date'],
            'location_name' => ['required', 'string', 'max:255'],
            'area' => ['required', 'string', 'max:120'],
            'dealer' => ['nullable', 'string', 'max:150'],
            'district' => ['nullable', 'string', 'max:120'],
            'regency' => ['nullable', 'string', 'max:120'],
            'mechanics_count' => ['required', 'string', 'max:50'],
            'visitors_count' => ['required', 'string', 'max:50'],
            'motorkux_downloads' => ['required', 'string', 'max:50'],
            'service_count' => ['required', 'string', 'max:50'],
            'hot_prospect' => ['required', 'string', 'max:50'],
            'deal_on_spot' => ['required', 'string', 'max:50'],
            'sales_count' => ['required', 'string', 'max:50'],
            'qr_scan_count' => ['required', 'string', 'max:50'],
            'test_ride_count' => ['required', 'string', 'max:50'],
            'display_products' => ['nullable'],
            'player_name' => ['nullable', 'string', 'max:150'],
            'player_phone' => ['nullable', 'string', 'max:40'],
            'singer_name' => ['nullable', 'string', 'max:150'],
            'singer_phone' => ['nullable', 'string', 'max:40'],
            'check_in_time' => ['nullable', 'string', 'max:30'],
            'check_out_time' => ['nullable', 'string', 'max:30'],
            'notes' => ['nullable', 'string'],
            'status' => ['nullable', 'in:draft,submitted,verified'],
            'photos' => ['nullable', 'array'],
            'photos.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'remove_photo_ids' => ['nullable'],
        ]);
    }

    private function storePhotos(Request $request, ActivityReport $report): void
    {
        if (!$request->hasFile('photos')) {
            return;
        }

        foreach ($request->file('photos') as $file) {
            $path = $file->store('reports/photos', 'public');
            $report->photos()->create([
                'photo_path' => $path,
                'caption' => $report->event_name,
                'taken_at' => now(),
            ]);
        }
    }
}
