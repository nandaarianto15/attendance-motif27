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
use Illuminate\Validation\ValidationException;

class ActivityReportController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $relations = ['event.team', 'submitter:id,name', 'photos'];
        if ($user->role?->name !== 'member') {
            $relations[] = 'attendance';
        }
        $query = ActivityReport::with($relations);

        if ($user->role?->name === 'member') {
            $query->where('submitted_by', $user->id);
        } elseif ($user->role?->name === 'pic') {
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

        $event = RoadshowEvent::with('team')->findOrFail($validated['roadshow_event_id']);
        if (! $this->userCanAccessEvent($request->user(), $event)) {
            return response()->json(['message' => 'Anda tidak ditugaskan pada event ini.'], 403);
        }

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

    public function show(Request $request, ActivityReport $report): JsonResponse
    {
        if (! $this->userCanAccessReport($request->user(), $report)) {
            return response()->json(['message' => 'Anda tidak memiliki akses ke laporan ini.'], 403);
        }

        $relations = ['event.team', 'photos', 'submitter:id,name,email'];
        if ($request->user()->role?->name !== 'member') {
            $relations[] = 'attendance.members';
        }
        $report->load($relations);

        return response()->json(['data' => $report]);
    }

    public function update(Request $request, ActivityReport $report): JsonResponse
    {
        if (! $this->userCanAccessReport($request->user(), $report, true)) {
            return response()->json(['message' => 'Anda tidak memiliki izin mengubah laporan ini.'], 403);
        }

        $validated = $this->validateReport($request, $report->id);

        if ($request->user()->role?->name === 'member' && ($validated['status'] ?? null) === 'verified') {
            $validated['status'] = $report->status === 'verified' ? 'verified' : 'submitted';
        }

        $report = DB::transaction(function () use ($request, $report, $validated) {
            $displayProducts = is_string($validated['display_products'] ?? null)
                ? json_decode($validated['display_products'], true)
                : ($validated['display_products'] ?? []);

            $report->update([
                ...collect($validated)->except(['photos', 'display_products', 'remove_photo_ids'])->toArray(),
                'display_products' => $displayProducts,
            ]);

            if (! empty($validated['remove_photo_ids'])) {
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

    public function exportPdf(Request $request, ActivityReport $report, ExportService $exportService)
    {
        if (! $this->userCanAccessReport($request->user(), $report)) {
            return response()->json(['message' => 'Anda tidak memiliki akses mengekspor laporan ini.'], 403);
        }

        return $exportService->exportActivityReportPdf($report);
    }

    public function exportExcel(Request $request, ActivityReport $report, ExportService $exportService)
    {
        if (! $this->userCanAccessReport($request->user(), $report)) {
            return response()->json(['message' => 'Anda tidak memiliki akses mengekspor laporan ini.'], 403);
        }

        return $exportService->exportActivityReportExcel($report);
    }

    private function validateReport(Request $request, ?int $ignoreId = null): array
    {
        $displayProducts = $request->input('display_products');
        if (is_string($displayProducts) && $displayProducts !== '') {
            try {
                $request->merge([
                    'display_products' => json_decode($displayProducts, true, 512, JSON_THROW_ON_ERROR),
                ]);
            } catch (\JsonException) {
                throw ValidationException::withMessages([
                    'display_products' => 'Format daftar produk tidak valid.',
                ]);
            }
        }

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
            'mechanics_count' => ['required', 'integer', 'min:0'],
            'visitors_count' => ['required', 'integer', 'min:0'],
            'motorkux_downloads' => ['required', 'integer', 'min:0'],
            'service_count' => ['required', 'integer', 'min:0'],
            'hot_prospect' => ['required', 'integer', 'min:0'],
            'deal_on_spot' => ['required', 'integer', 'min:0'],
            'sales_count' => ['required', 'integer', 'min:0'],
            'qr_scan_count' => ['required', 'integer', 'min:0'],
            'test_ride_count' => ['required', 'integer', 'min:0'],
            'display_products' => ['nullable', 'array'],
            'display_products.*.name' => ['required', 'string', 'max:150'],
            'display_products.*.unit_count' => ['nullable', 'integer', 'min:0'],
            'player_name' => ['nullable', 'string', 'max:150'],
            'player_phone' => ['nullable', 'string', 'max:40'],
            'singer_name' => ['nullable', 'string', 'max:150'],
            'singer_phone' => ['nullable', 'string', 'max:40'],
            'check_in_time' => ['nullable', 'date_format:H:i,H:i:s'],
            'check_out_time' => ['nullable', 'date_format:H:i,H:i:s'],
            'notes' => ['nullable', 'string'],
            'status' => ['nullable', 'in:draft,submitted,verified'],
            'photos' => ['nullable', 'array'],
            'photos.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'remove_photo_ids' => ['nullable'],
        ]);
    }

    private function storePhotos(Request $request, ActivityReport $report): void
    {
        if (! $request->hasFile('photos')) {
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

    private function userCanAccessEvent($user, RoadshowEvent $event): bool
    {
        if (in_array($user->role?->name, ['super_admin', 'admin'], true)) {
            return true;
        }

        return $event->team?->pic_user_id === $user->id
            || ($event->team && $event->team->members()->where('user_id', $user->id)->where('is_active', true)->exists())
            || $event->personnel()->where('user_id', $user->id)->exists();
    }

    private function userCanAccessReport($user, ActivityReport $report, bool $forWrite = false): bool
    {
        $roleName = $user->role?->name;
        if (in_array($roleName, ['super_admin', 'admin'], true)) {
            return true;
        }

        if ($roleName === 'member') {
            return $report->submitted_by === $user->id;
        }

        if ($roleName === 'pic') {
            return $report->submitted_by === $user->id
                || $report->event?->team?->pic_user_id === $user->id;
        }

        return false;
    }
}
