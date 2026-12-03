<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\RoadshowEvent;
use App\Models\TeamMember;
use App\Models\User;
use App\Services\GeoService;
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
        $query = Attendance::with([
            'event:id,event_code,name,event_date,start_time,end_time,area,location_name,dealer,dealer_id,latitude,longitude,status',
            'event.dealerRecord:id,name',
            'team:id,name,code',
            'submitter:id,name',
            'members',
        ]);

        $roleName = $user->role?->name;
        if ($roleName === 'member') {
            $query->where('submitted_by', $user->id);
        } elseif ($roleName === 'pic') {
            $query->where(function ($q) use ($user) {
                $q->where('submitted_by', $user->id)
                    ->orWhereHas('team', fn ($t) => $t->where('pic_user_id', $user->id));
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

    public function show(Request $request, Attendance $attendance): JsonResponse
    {
        $user = $request->user();
        $roleName = $user->role?->name;
        if ($roleName === 'member' && $attendance->submitted_by !== $user->id) {
            return response()->json(['message' => 'Anda hanya dapat melihat absensi milik sendiri.'], 403);
        }
        if ($roleName === 'pic' && $attendance->submitted_by !== $user->id && $attendance->team?->pic_user_id !== $user->id) {
            return response()->json(['message' => 'Anda tidak memiliki akses ke data absensi ini.'], 403);
        }

        $attendance->load(['event.dealerRecord', 'team', 'submitter:id,name,email', 'members']);

        return response()->json(['data' => $attendance]);
    }

    public function checkIn(
        Request $request,
        NotificationService $notificationService
    ): JsonResponse {
        $user = $request->user();

        $validated = $request->validate([
            'roadshow_event_id' => ['required', 'exists:roadshow_events,id'],
            'team_id' => ['nullable', 'exists:teams,id'],
            'area' => ['required', 'string', 'max:120'],
            'location_name' => ['required', 'string', 'max:255'],
            'district' => ['nullable', 'string', 'max:120'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'members' => ['nullable'],
            'client_reported_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);

        // Authoritative personnel name from authenticated user (cannot be spoofed from frontend)
        $authoritativeName = $user->name;
        $canTagMultiple = in_array($user->role?->name, ['super_admin', 'admin', 'pic'], true);

        $rawMembers = is_string($validated['members'] ?? null)
            ? json_decode($validated['members'], true)
            : ($validated['members'] ?? []);

        if ($canTagMultiple) {
            if (!is_array($rawMembers) || count($rawMembers) === 0) {
                return response()->json([
                    'message' => 'PIC wajib memilih minimal satu anggota team yang hadir.',
                ], 422);
            }
            $members = $rawMembers;
        } else {
            // Non-PIC member only records themselves
            $tm = TeamMember::where('user_id', $user->id)->first();
            $members = [[
                'team_member_id' => $tm?->id,
                'name' => $authoritativeName,
                'role' => $tm?->role_in_team ?? $user->position ?? 'Member',
            ]];
        }

        $event = RoadshowEvent::with(['team', 'dealerRecord'])->findOrFail($validated['roadshow_event_id']);
        $teamId = $validated['team_id'] ?? $event->team_id;

        if (in_array($event->status, ['completed', 'cancelled'], true)) {
            return response()->json(['message' => 'Event sudah selesai atau dibatalkan dan tidak dapat diabsen.'], 422);
        }

        if (Carbon::parse($event->event_date)->lt(Carbon::today())) {
            return response()->json(['message' => 'Event lampau tidak dapat dilakukan check-in.'], 422);
        }

        if (!in_array($user->role?->name, ['super_admin', 'admin'], true)) {
            $isAssigned = $event->team?->pic_user_id === $user->id
                || ($event->team && $event->team->members()->where('user_id', $user->id)->exists())
                || $event->personnel()->where('user_id', $user->id)->exists();

            if (!$isAssigned) {
                return response()->json(['message' => 'Anda tidak ditugaskan pada event ini.'], 403);
            }
        }

        // Server-side authoritative timestamp & drift check
        $serverNow = Carbon::now();
        $clientReported = !empty($validated['client_reported_at']) ? Carbon::parse($validated['client_reported_at']) : null;
        $driftSeconds = $clientReported ? abs($serverNow->diffInSeconds($clientReported, false)) : 0;

        if ($driftSeconds > 900) {
            return response()->json([
                'message' => 'Terdeteksi perbedaan waktu perangkat yang tidak wajar (>15 menit). Pastikan jam perangkat Anda akurat.',
            ], 422);
        }

        $attendance = DB::transaction(function () use (
            $request,
            $user,
            $validated,
            $event,
            $teamId,
            $authoritativeName,
            $members,
            $serverNow,
            $clientReported,
            $driftSeconds
        ) {
            $existing = Attendance::where('roadshow_event_id', $event->id)
                ->where('submitted_by', $user->id)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                abort(409, 'Anda sudah melakukan check-in untuk event ini.');
            }

            $distance = GeoService::distanceMeters(
                $event->latitude,
                $event->longitude,
                (float) $validated['latitude'],
                (float) $validated['longitude']
            );

            // Store original camera image cleanly without altering the original file
            $photoPath = $request->file('photo')->store('attendance/check-in', 'public');

            $attendance = Attendance::create([
                'roadshow_event_id' => $event->id,
                'team_id' => $teamId,
                'submitted_by' => $request->user()->id,
                'attendance_date' => $serverNow->toDateString(),
                'area' => $validated['area'],
                'location_name' => $validated['location_name'],
                'district' => $validated['district'] ?? $event->district,
                'personnel_name' => $authoritativeName,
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

            return $attendance->load(['event.dealerRecord', 'team', 'members']);
        });

        $admins = User::whereHas('role', fn ($q) => $q->whereIn('name', ['super_admin', 'admin']))->get();
        $notificationService->notifyUsers(
            $admins,
            'attendance_submitted',
            "Check-In: {$event->name}",
            "{$authoritativeName} melakukan check-in untuk team {$event->team_display_name} di {$validated['location_name']}.",
            $event
        );

        return response()->json([
            'message' => 'Check-in absensi berhasil dicatat.',
            'data' => $attendance,
        ], 201);
    }

    public function checkOut(
        Request $request,
        Attendance $attendance
    ): JsonResponse {
        $user = $request->user();
        $roleName = $user->role?->name;
        if ($roleName === 'member' && $attendance->submitted_by !== $user->id) {
            return response()->json(['message' => 'Anda hanya dapat melakukan check-out pada absensi milik sendiri.'], 403);
        }
        if ($roleName === 'pic' && $attendance->submitted_by !== $user->id && $attendance->team?->pic_user_id !== $user->id) {
            return response()->json(['message' => 'Anda tidak memiliki akses untuk check-out absensi ini.'], 403);
        }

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

        $attendance = DB::transaction(function () use ($request, $attendance, $event, $validated, $serverNow) {
            $distance = GeoService::distanceMeters(
                $event?->latitude,
                $event?->longitude,
                (float) $validated['latitude'],
                (float) $validated['longitude']
            );

            // Store original camera image cleanly without modifying the file
            $photoPath = $request->file('photo')->store('attendance/check-out', 'public');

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

            return $attendance->load(['event.dealerRecord', 'team', 'members']);
        });

        return response()->json([
            'message' => 'Check-out absensi berhasil dicatat.',
            'data' => $attendance,
        ]);
    }
}
