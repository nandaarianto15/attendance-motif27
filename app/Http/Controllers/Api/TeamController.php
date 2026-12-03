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

    public function availableUsers(Request $request): JsonResponse
    {
        if (!in_array($request->user()->role?->name, ['super_admin', 'admin', 'pic'], true)) {
            return response()->json(['message' => 'Anda tidak memiliki izin mengakses daftar user.'], 403);
        }

        $users = User::with('role:id,name,display_name')
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'role_id', 'name', 'email', 'phone', 'position']);

        return response()->json(['data' => $users]);
    }

    public function quickRegisterMember(Request $request): JsonResponse
    {
        if (!in_array($request->user()->role?->name, ['super_admin', 'admin', 'pic'], true)) {
            return response()->json(['message' => 'Hanya Admin atau PIC yang dapat mendaftarkan anggota baru.'], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'phone' => ['required', 'string', 'max:30', 'unique:users,phone'],
            'email' => ['nullable', 'email', 'max:150', 'unique:users,email'],
            'position' => ['nullable', 'string', 'max:60'],
        ], [
            'phone.required' => 'Nomor HP wajib diisi.',
            'phone.unique' => 'Nomor HP sudah terdaftar pada akun lain.',
            'email.unique' => 'Email sudah terdaftar pada akun lain.',
        ]);

        $cleanPhone = preg_replace('/[^0-9]/', '', $validated['phone']) ?: $validated['phone'];
        $email = !empty($validated['email']) ? trim($validated['email']) : "member.{$cleanPhone}@gmail.com";

        if (User::where('email', $email)->exists()) {
            return response()->json([
                'message' => 'Email otomatis bentrok dengan akun yang sudah ada. Silakan isi email unik.',
            ], 422);
        }

        $memberRole = Role::where('name', 'member')->firstOrFail();

        $createdUser = User::create([
            'role_id' => $memberRole->id,
            'name' => trim($validated['name']),
            'email' => $email,
            'phone' => trim($validated['phone']),
            'position' => !empty($validated['position']) ? trim($validated['position']) : 'Member',
            'is_active' => true,
            'must_change_password' => true,
            'password' => trim($validated['phone']), // Hashed via User model 'hashed' cast
        ]);

        return response()->json([
            'message' => 'Anggota baru berhasil didaftarkan dengan role Member (password awal = Nomor HP).',
            'data' => $createdUser->load('role:id,name,display_name'),
        ], 201);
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
            'member_user_ids' => ['nullable', 'array'],
            'member_user_ids.*' => ['integer', 'distinct', 'exists:users,id'],
        ]);

        $team = DB::transaction(function () use ($validated) {
            $team = Team::create(collect($validated)->except('member_user_ids')->toArray());

            $userIds = collect($validated['member_user_ids'] ?? [])
                ->when(!empty($validated['pic_user_id']), fn ($c) => $c->prepend((int) $validated['pic_user_id']))
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values();

            if ($userIds->isNotEmpty()) {
                $users = User::with('role')->whereIn('id', $userIds)->get()->keyBy('id');
                foreach ($userIds as $uid) {
                    $u = $users->get($uid);
                    if (!$u) {
                        continue;
                    }
                    // Prevent duplicate member in the same team
                    $alreadyExists = $team->members()
                        ->where(function ($q) use ($u) {
                            $q->where('user_id', $u->id);
                            if ($u->phone) {
                                $q->orWhere('phone', $u->phone);
                            }
                        })
                        ->exists();

                    if (!$alreadyExists) {
                        $roleInTeam = ((int) ($validated['pic_user_id'] ?? 0) === $u->id || $u->role?->name === 'pic')
                            ? 'PIC'
                            : ($u->position ?: 'Sales');

                        $team->members()->create([
                            'user_id' => $u->id,
                            'name' => $u->name,
                            'role_in_team' => $roleInTeam,
                            'phone' => $u->phone,
                            'is_active' => true,
                        ]);
                    }
                }
            }

            return $team;
        });

        return response()->json([
            'message' => 'Team berhasil dibuat.',
            'data' => $team->load(['pic', 'members']),
        ], 201);
    }

    public function show(Request $request, Team $team): JsonResponse
    {
        $user = $request->user();
        $roleName = $user->role?->name;
        if (!in_array($roleName, ['super_admin', 'admin'], true)) {
            $isMemberOrPic = $team->pic_user_id === $user->id
                || $team->members()->where('user_id', $user->id)->exists();
            if (!$isMemberOrPic) {
                return response()->json(['message' => 'Anda tidak memiliki akses ke team ini.'], 403);
            }
        }

        $team->load([
            'pic:id,name,email,phone',
            'members.user:id,name,email,phone',
        ]);

        return response()->json(['data' => $team]);
    }

    public function history(Request $request, Team $team): JsonResponse
    {
        $user = $request->user();
        if ($user->role?->name === 'member') {
            return response()->json(['message' => 'Member tidak memiliki akses ke riwayat team.'], 403);
        }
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

        if ($team->members()->where('phone', $validated['phone'])->exists()) {
            return response()->json(['message' => 'Anggota dengan nomor HP ini sudah terdaftar dalam team.'], 422);
        }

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
