<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\EventAssignmentLog;
use App\Models\RoadshowEvent;
use App\Models\Role;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TeamController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Team::with(['pic:id,name,email,phone', 'members.user:id,name,email,phone'])
            ->withCount(['members', 'events', 'attendances']);

        if ($user->role?->name === 'pic') {
            $query->where(function ($q) use ($user) {
                $q->where('pic_user_id', $user->id)
                    ->orWhereHas('members', fn ($m) => $m->where('user_id', $user->id));
            });
        } elseif ($user->role?->name === 'member') {
            $query->whereHas('members', fn ($m) => $m->where('user_id', $user->id));
        }

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('area', 'like', "%{$search}%");
            });
        }

        return response()->json(['data' => $query->orderBy('name')->get()]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150', 'unique:teams,name'],
            'code' => ['required', 'string', 'max:20', 'unique:teams,code'],
            'area' => ['nullable', 'string', 'max:100'],
            'pic_user_id' => ['nullable', 'exists:users,id'],
            'description' => ['nullable', 'string'],
            'is_active' => ['boolean'],
        ]);

        $team = Team::create($validated);

        return response()->json([
            'message' => 'Team berhasil dibuat.',
            'data' => $team->load(['pic', 'members']),
        ], 201);
    }

    public function show(Team $team): JsonResponse
    {
        $team->load([
            'pic:id,name,email,phone',
            'members.user:id,name,email,phone',
        ]);

        return response()->json(['data' => $team]);
    }

    public function history(Request $request, Team $team): JsonResponse
    {
        $user = $request->user();
        if ($user->role?->name === 'pic' && $team->pic_user_id !== $user->id) {
            return response()->json(['message' => 'PIC hanya dapat melihat riwayat team yang dipimpinnya.'], 403);
        }

        $eventsQuery = RoadshowEvent::with([
            'dealerRecord:id,name',
            'personnel',
            'attendances.members',
            'attendances.submitter:id,name',
            'activityReport.photos',
        ])->where('team_id', $team->id);

        if ($dateFrom = $request->string('date_from')->toString()) {
            $eventsQuery->whereDate('event_date', '>=', $dateFrom);
        }
        if ($dateTo = $request->string('date_to')->toString()) {
            $eventsQuery->whereDate('event_date', '<=', $dateTo);
        }
        if ($eventId = $request->integer('event_id')) {
            $eventsQuery->where('id', $eventId);
        }
        if ($memberId = $request->integer('member_id')) {
            $eventsQuery->whereHas('personnel', fn ($q) => $q->where('team_member_id', $memberId));
        }

        $events = $eventsQuery->orderByDesc('event_date')->get()->map(function ($event) use ($team) {
            $attendance = $event->attendances->first();
            $assigned = $event->personnel->isNotEmpty()
                ? $event->personnel
                : $team->members;

            $presentNames = collect();
            $presentIds = collect();
            if ($attendance) {
                foreach ($attendance->members as $am) {
                    $presentNames->push(mb_strtolower(trim($am->name)));
                    if ($am->team_member_id) {
                        $presentIds->push($am->team_member_id);
                    }
                }
            }

            $memberBreakdown = $assigned->map(function ($m) use ($presentIds, $presentNames, $attendance) {
                $mId = $m->team_member_id ?? $m->id;
                $isPresent = $attendance && (
                    ($mId && $presentIds->contains($mId)) ||
                    $presentNames->contains(mb_strtolower(trim($m->name)))
                );

                return [
                    'name' => $m->name,
                    'role' => $m->role ?? $m->role_in_team,
                    'present' => (bool) $isPresent,
                ];
            })->values();

            return [
                'id' => $event->id,
                'event_code' => $event->event_code,
                'name' => $event->name,
                'event_date' => $event->event_date?->format('Y-m-d'),
                'start_time' => $event->start_time,
                'end_time' => $event->end_time,
                'location_name' => $event->location_name,
                'area' => $event->area,
                'dealer' => $event->dealerRecord?->name ?? $event->dealer,
                'status' => $event->status,
                'assigned_members' => $memberBreakdown,
                'present_count' => $memberBreakdown->where('present', true)->count(),
                'absent_count' => $memberBreakdown->where('present', false)->count(),
                'attendance' => $attendance ? [
                    'id' => $attendance->id,
                    'personnel_name' => $attendance->personnel_name,
                    'check_in_at' => $attendance->check_in_at?->toIso8601String(),
                    'check_out_at' => $attendance->check_out_at?->toIso8601String(),
                    'check_in_photo_url' => $attendance->check_in_photo_url,
                    'check_out_photo_url' => $attendance->check_out_photo_url,
                    'status' => $attendance->status,
                ] : null,
                'activity_report' => $event->activityReport ? [
                    'id' => $event->activityReport->id,
                    'visitors_count' => $event->activityReport->visitors_count,
                    'hot_prospect' => $event->activityReport->hot_prospect,
                    'deal_on_spot' => $event->activityReport->deal_on_spot,
                    'status' => $event->activityReport->status,
                    'photos' => $event->activityReport->photos,
                ] : null,
            ];
        });

        $assignmentLogs = EventAssignmentLog::with(['event:id,event_code,name', 'changer:id,name'])
            ->where('team_id', $team->id)
            ->latest()
            ->limit(30)
            ->get();

        return response()->json([
            'team' => $team->load(['pic:id,name', 'members']),
            'events' => $events,
            'assignment_logs' => $assignmentLogs,
        ]);
    }

    public function update(Request $request, Team $team): JsonResponse
    {
        $user = $request->user();
        if ($user->role?->name === 'pic' && $team->pic_user_id !== $user->id) {
            return response()->json(['message' => 'PIC hanya dapat mengubah team yang dipimpinnya.'], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150', 'unique:teams,name,' . $team->id],
            'code' => ['required', 'string', 'max:20', 'unique:teams,code,' . $team->id],
            'area' => ['nullable', 'string', 'max:100'],
            'pic_user_id' => ['nullable', 'exists:users,id'],
            'description' => ['nullable', 'string'],
            'is_active' => ['boolean'],
        ]);

        $team->update($validated);

        return response()->json([
            'message' => 'Team berhasil diperbarui.',
            'data' => $team->load(['pic', 'members']),
        ]);
    }

    public function destroy(Team $team): JsonResponse
    {
        $team->delete();

        return response()->json(['message' => 'Team berhasil dihapus.']);
    }

    public function addMember(Request $request, Team $team): JsonResponse
    {
        $user = $request->user();
        if ($user->role?->name === 'pic' && $team->pic_user_id !== $user->id) {
            return response()->json(['message' => 'PIC hanya dapat menambahkan anggota ke team yang dipimpinnya.'], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'role_in_team' => ['required', 'string', 'max:50'],
            'phone' => ['required', 'string', 'max:30', 'unique:users,phone'],
            'email' => ['nullable', 'email', 'max:150', 'unique:users,email'],
        ], [
            'phone.required' => 'Nomor HP wajib diisi untuk pembuatan akun otomatis.',
            'phone.unique' => 'Nomor HP sudah terdaftar pada akun lain.',
            'email.unique' => 'Email sudah terdaftar pada akun lain.',
        ]);

        $member = DB::transaction(function () use ($team, $validated) {
            $cleanPhone = preg_replace('/[^0-9]/', '', $validated['phone']) ?: $validated['phone'];
            $email = $validated['email'] ?? ("member.{$cleanPhone}@gmail.com");

            if (User::where('email', $email)->exists()) {
                abort(422, 'Email otomatis bentrok dengan akun yang sudah ada. Silakan isi email unik.');
            }

            $targetRoleName = strtoupper($validated['role_in_team']) === 'PIC' ? 'pic' : 'member';
            $role = Role::where('name', $targetRoleName)->firstOrFail();

            $createdUser = User::create([
                'role_id' => $role->id,
                'name' => $validated['name'],
                'email' => $email,
                'phone' => $validated['phone'],
                'position' => $validated['role_in_team'],
                'is_active' => true,
                'must_change_password' => true,
                'password' => $validated['phone'], // Auto hashed by User model cast
            ]);

            return $team->members()->create([
                'user_id' => $createdUser->id,
                'name' => $validated['name'],
                'role_in_team' => $validated['role_in_team'],
                'phone' => $validated['phone'],
                'is_active' => true,
            ]);
        });

        return response()->json([
            'message' => 'Anggota & akun login otomatis berhasil dibuat (password awal = No. HP).',
            'data' => $member->load('user:id,name,email,phone'),
        ], 201);
    }

    public function removeMember(Request $request, Team $team, TeamMember $member): JsonResponse
    {
        $user = $request->user();
        if ($user->role?->name === 'pic' && $team->pic_user_id !== $user->id) {
            return response()->json(['message' => 'PIC hanya dapat menghapus anggota dari team yang dipimpinnya.'], 403);
        }

        if ($member->team_id !== $team->id) {
            return response()->json(['message' => 'Anggota tidak termasuk dalam team ini.'], 404);
        }

        $member->delete();

        return response()->json(['message' => 'Anggota berhasil dihapus dari team.']);
    }
}
