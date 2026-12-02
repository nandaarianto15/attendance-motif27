<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\RoadshowEvent;
use App\Models\User;
use App\Services\GeoService;
use App\Services\ImageWatermarkService;
use App\Services\NotificationService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AttendanceController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Attendance::with(['event:id,event_code,name,event_date,area,location_name,latitude,longitude,status', 'team:id,name,code', 'submitter:id,name', 'members']);

        if (!in_array($user->role?->name, ['super_admin', 'admin'], true)) {
            $query->where(function ($q) use ($user) {
                $q->where('submitted_by', $user->id)
                    ->orWhereHas('team', fn ($t) => $t->where('pic_user_id', $user->id))
                    ->orWhereHas('team.members', fn ($m) => $m->where('user_id', $user->id));
            });
        }

        if ($eventId = $request->integer('roadshow_event_id')) {
            $query->where('roadshow_event_id', $eventId);
        }

        if ($teamId = $request->integer('team_id')) {
            $query->where('team_id', $teamId);
        }

        if ($status = $request->string('status')->toString()) {
            $query->where('status', $status);
        }

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('personnel_name', 'like', "%{$search}%")
                    ->orWhere('location_name', 'like', "%{$search}%")
                    ->orWhere('area', 'like', "%{$search}%")
                    ->orWhereHas('event', fn ($e) => $e->where('name', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max($request->integer('per_page', 12), 1), 100);

        return response()->json($query->latest('attendance_date')->latest('id')->paginate($perPage));
    }

    public function show(Attendance $attendance): JsonResponse
    {
        $attendance->load(['event', 'team', 'submitter:id,name,email', 'members']);

        return response()->json(['data' => $attendance]);
    }

    public function checkIn(
        Request $request,
        ImageWatermarkService $watermarkService,
        NotificationService $notificationService
    ): JsonResponse {
        $validated = $request->validate([
            'roadshow_event_id' => ['required', 'exists:roadshow_events,id'],
            'team_id' => ['nullable', 'exists:teams,id'],
            'area' => ['required', 'string', 'max:120'],
            'location_name' => ['required', 'string', 'max:255'],
            'district' => ['nullable', 'string', 'max:120'],
            'personnel_name' => ['required', 'string', 'max:150'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'members' => ['required'], // JSON string or array
            'client_reported_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);

        $members = is_string($validated['members'])
            ? json_decode($validated['members'], true)
            : $validated['members'];

        if (!is_array($members) || count($members) === 0) {
            return response()->json([
                'message' => 'Pilih minimal satu anggota team yang hadir.',
            ], 422);
        }

        $event = RoadshowEvent::with('team')->findOrFail($validated['roadshow_event_id']);
        $teamId = $validated['team_id'] ?? $event->team_id;

        // Server-side authoritative timestamp & drift check
        $serverNow = Carbon::now();
        $clientReported = !empty($validated['client_reported_at']) ? Carbon::parse($validated['client_reported_at']) : null;
        $driftSeconds = $clientReported ? abs($serverNow->diffInSeconds($clientReported, false)) : 0;

        if ($driftSeconds > 900) { // > 15 minutes
            return response()->json([
                'message' => 'Terdeteksi perbedaan waktu perangkat yang tidak wajar (>15 menit). Pastikan jam perangkat Anda akurat.',
            ], 422);
        }

        $attendance = DB::transaction(function () use (
            $request,
            $validated,
            $event,
            $teamId,
            $members,
            $serverNow,
            $clientReported,
            $driftSeconds,
            $watermarkService
        ) {
            $existing = Attendance::where('roadshow_event_id', $event->id)
                ->where('team_id', $teamId)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                abort(409, 'Absensi check-in untuk event dan team ini sudah tercatat oleh ' . $existing->personnel_name . '.');
            }

            $distance = GeoService::distanceMeters(
                $event->latitude,
                $event->longitude,
                (float) $validated['latitude'],
                (float) $validated['longitude']
            );

            $photoPath = $watermarkService->storeWithTimestampOverlay(
                $request->file('photo'),
                'attendance/check-in',
                [
                    'type' => 'CHECK-IN',
                    'timestamp' => $serverNow->format('d M Y H:i:s'),
                    'event_name' => $event->name,
                    'personnel_name' => $validated['personnel_name'],
                    'location' => $validated['location_name'] . ' (' . $validated['area'] . ')',
                    'gps' => number_format((float) $validated['latitude'], 6) . ', ' . number_format((float) $validated['longitude'], 6),
                ]
            );

            $attendance = Attendance::create([
                'roadshow_event_id' => $event->id,
                'team_id' => $teamId,
                'submitted_by' => $request->user()->id,
                'attendance_date' => $serverNow->toDateString(),
                'area' => $validated['area'],
                'location_name' => $validated['location_name'],
                'district' => $validated['district'] ?? $event->district,
                'personnel_name' => $validated['personnel_name'],
                'check_in_at' => $serverNow,
                'check_in_lat' => $validated['latitude'],
                'check_in_lng' => $validated['longitude'],
                'check_in_distance_meters' => $distance,
                'check_in_photo' => $photoPath,
                'check_in_ip' => $request->ip(),
                'check_in_user_agent' => substr((string) $request->userAgent(), 0, 500),
                'client_reported_at' => $clientReported,
                'time_drift_seconds' => $driftSeconds,
                'status' => 'checked_in',
                'notes' => $validated['notes'] ?? null,
            ]);

            foreach ($members as $m) {
                $attendance->members()->create([
                    'team_member_id' => $m['team_member_id'] ?? null,
                    'name' => $m['name'] ?? '-',
                    'role' => $m['role'] ?? null,
                ]);
            }

            if ($event->status === 'scheduled') {
                $event->update(['status' => 'ongoing']);
            }

            return $attendance->load(['event', 'team', 'members']);
        });

        // Notify admins
        $admins = User::whereHas('role', fn ($q) => $q->whereIn('name', ['super_admin', 'admin']))->get();
        $notificationService->notifyUsers(
            $admins,
            'attendance_submitted',
            "Check-In: {$event->name}",
            "{$validated['personnel_name']} melakukan check-in untuk team {$event->team_display_name} di {$validated['location_name']}.",
            $event
        );

        return response()->json([
            'message' => 'Check-in absensi berhasil dicatat.',
            'data' => $attendance,
        ], 201);
    }

    public function checkOut(
        Request $request,
        Attendance $attendance,
        ImageWatermarkService $watermarkService
    ): JsonResponse {
        if ($attendance->status === 'completed' || $attendance->check_out_at !== null) {
            return response()->json([
                'message' => 'Absensi check-out untuk event ini sudah dilakukan.',
            ], 409);
        }

        $validated = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'notes' => ['nullable', 'string'],
        ]);

        $serverNow = Carbon::now();
        $event = $attendance->event;

        $attendance = DB::transaction(function () use ($request, $attendance, $event, $validated, $serverNow, $watermarkService) {
            $distance = GeoService::distanceMeters(
                $event?->latitude,
                $event?->longitude,
                (float) $validated['latitude'],
                (float) $validated['longitude']
            );

            $photoPath = $watermarkService->storeWithTimestampOverlay(
                $request->file('photo'),
                'attendance/check-out',
                [
                    'type' => 'CHECK-OUT',
                    'timestamp' => $serverNow->format('d M Y H:i:s'),
                    'event_name' => $event?->name ?? $attendance->location_name,
                    'personnel_name' => $attendance->personnel_name,
                    'location' => $attendance->location_name . ' (' . $attendance->area . ')',
                    'gps' => number_format((float) $validated['latitude'], 6) . ', ' . number_format((float) $validated['longitude'], 6),
                ]
            );

            $attendance->update([
                'check_out_at' => $serverNow,
                'check_out_lat' => $validated['latitude'],
                'check_out_lng' => $validated['longitude'],
                'check_out_distance_meters' => $distance,
                'check_out_photo' => $photoPath,
                'check_out_ip' => $request->ip(),
                'check_out_user_agent' => substr((string) $request->userAgent(), 0, 500),
                'status' => 'completed',
                'notes' => $validated['notes'] ?? $attendance->notes,
            ]);

            if ($event && $event->status === 'ongoing') {
                $event->update(['status' => 'completed']);
            }

            return $attendance->load(['event', 'team', 'members']);
        });

        return response()->json([
            'message' => 'Check-out absensi berhasil dicatat.',
            'data' => $attendance,
        ]);
    }
}
