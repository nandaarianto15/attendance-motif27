<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Team;
use App\Models\TeamMember;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TeamController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Team::with(['pic:id,name,email,phone', 'members.user:id,name,email,phone'])
            ->withCount(['members', 'events', 'attendances']);

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('area', 'like', "%{$search}%");
            });
        }

        $teams = $query->orderBy('name')->get();

        return response()->json(['data' => $teams]);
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
            'members.eventAssignments.event:id,event_code,name,event_date,area,location_name,status',
            'members.attendanceRecords.attendance:id,roadshow_event_id,attendance_date,check_in_at,check_out_at,status',
            'events' => fn ($q) => $q->latest('event_date')->limit(15),
        ]);

        return response()->json(['data' => $team]);
    }

    public function update(Request $request, Team $team): JsonResponse
    {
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
        $validated = $request->validate([
            'user_id' => ['nullable', 'exists:users,id'],
            'name' => ['required', 'string', 'max:150'],
            'role_in_team' => ['required', 'string', 'max:50'],
            'phone' => ['nullable', 'string', 'max:30'],
        ]);

        $member = DB::transaction(function () use ($team, $validated) {
            return $team->members()->create($validated);
        });

        return response()->json([
            'message' => 'Anggota berhasil ditambahkan ke team.',
            'data' => $member,
        ], 201);
    }

    public function removeMember(Team $team, TeamMember $member): JsonResponse
    {
        if ($member->team_id !== $team->id) {
            return response()->json(['message' => 'Anggota tidak thuộc team ini.'], 404);
        }

        $member->delete();

        return response()->json(['message' => 'Anggota berhasil dihapus dari team.']);
    }
}
