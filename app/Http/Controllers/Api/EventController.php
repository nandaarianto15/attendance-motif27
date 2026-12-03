<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Dealer;
use App\Models\EventAssignmentLog;
use App\Models\RoadshowEvent;
use App\Services\NotificationService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class EventController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = RoadshowEvent::with(['team.pic', 'dealerRecord', 'personnel', 'activityReport']);

        // RBAC scope
        if (! in_array($user->role?->name, ['super_admin', 'admin'], true)) {
            $query->where(function ($q) use ($user) {
                $q->whereHas('team', fn ($t) => $t->where('pic_user_id', $user->id))
                    ->orWhereHas('team.members', fn ($m) => $m->where('user_id', $user->id))
                    ->orWhereHas('personnel', fn ($p) => $p->where('user_id', $user->id));
            });
        }

        if ($request->boolean('assignable_only')) {
            $query->whereIn('status', ['scheduled', 'ongoing'])
                ->whereDate('event_date', '>=', Carbon::today()->toDateString());
        }

        if ($request->boolean('attendance_ready')) {
            $currentTime = Carbon::now()->format('H:i:s');
            $query->whereIn('status', ['scheduled', 'ongoing'])
                ->whereDate('event_date', Carbon::today()->toDateString())
                ->where(function ($q) use ($currentTime) {
                    $q->whereNull('start_time')->orWhere('start_time', '<=', $currentTime);
                })
                ->where(function ($q) use ($currentTime) {
                    $q->whereNull('end_time')->orWhere('end_time', '>=', $currentTime);
                });
        }

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('event_code', 'like', "%{$search}%")
                    ->orWhere('location_name', 'like', "%{$search}%")
                    ->orWhere('dealer', 'like', "%{$search}%")
                    ->orWhere('area', 'like', "%{$search}%")
                    ->orWhere('province', 'like', "%{$search}%");
            });
        }

        if ($area = $request->string('area')->toString()) {
            $query->where('area', $area);
        }

        if ($teamId = $request->integer('team_id')) {
            $query->where('team_id', $teamId);
        }

        if ($dealerId = $request->integer('dealer_id')) {
            $query->where('dealer_id', $dealerId);
        }

        if ($status = $request->string('status')->toString()) {
            $query->where('status', $status);
        }

        if ($dateFrom = $request->string('date_from')->toString()) {
            $query->whereDate('event_date', '>=', $dateFrom);
        }

        if ($dateTo = $request->string('date_to')->toString()) {
            $query->whereDate('event_date', '<=', $dateTo);
        }

        $sortBy = in_array($request->get('sort_by'), ['event_date', 'name', 'area', 'status', 'created_at'], true)
            ? $request->get('sort_by')
            : 'event_date';
        $sortDir = $request->get('sort_dir') === 'desc' ? 'desc' : 'asc';
        $query->orderBy($sortBy, $sortDir);

        if ($request->boolean('all')) {
            return response()->json(['data' => $query->get()]);
        }

        $perPage = min(max($request->integer('per_page', 12), 1), 100);

        return response()->json($query->paginate($perPage));
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validateEvent($request);

        if (! empty($validated['personnel']) && Carbon::parse($validated['event_date'])->lt(Carbon::today())) {
            return response()->json([
                'message' => 'Event dengan tanggal lampau tidak dapat diberikan penugasan baru.',
            ], 422);
        }

        $event = DB::transaction(function () use ($validated, $request) {
            $dealer = ! empty($validated['dealer_id']) ? Dealer::find($validated['dealer_id']) : null;
            $code = 'RDS-'.now()->format('Ym').'-'.strtoupper(Str::random(4));

            $event = RoadshowEvent::create([
                ...collect($validated)->except('personnel')->toArray(),
                'dealer' => $dealer?->name ?? ($validated['dealer'] ?? null),
                'custom_team_name' => null,
                'event_code' => $code,
                'created_by' => $request->user()->id,
            ]);

            if (! empty($validated['personnel'])) {
                $this->syncPersonnel($event, $validated['personnel']);
            }

            EventAssignmentLog::create([
                'roadshow_event_id' => $event->id,
                'team_id' => $event->team_id,
                'changed_by' => $request->user()->id,
                'action' => 'assigned',
                'description' => 'Penugasan awal dibuat dengan '.count($validated['personnel'] ?? []).' personil.',
                'snapshot' => $validated['personnel'] ?? [],
            ]);

            return $event->load(['team', 'dealerRecord', 'personnel']);
        });

        return response()->json([
            'message' => 'Jadwal roadshow berhasil dibuat.',
            'data' => $event,
        ], 201);
    }

    public function show(Request $request, RoadshowEvent $event): JsonResponse
    {
        if (! $this->userCanAccessEvent($request->user(), $event)) {
            return response()->json(['message' => 'Anda tidak memiliki akses ke event ini.'], 403);
        }

        $attendances = $event->attendances()->with('members');
        if ($request->user()->role?->name === 'member') {
            $attendances->where('submitted_by', $request->user()->id);
        }

        $event->load([
            'team' => fn ($query) => $request->user()->role?->name === 'member'
                ? $query->select('id', 'name', 'code', 'area', 'pic_user_id')
                : $query->with('members'),
            'dealerRecord',
            'personnel',
            'activityReport.photos',
            'assignmentLogs.changer:id,name',
            'creator:id,name',
        ]);
        $event->setRelation('attendances', $attendances->get());

        return response()->json(['data' => $event]);
    }

    public function update(Request $request, RoadshowEvent $event): JsonResponse
    {
        $user = $request->user();
        if ($user->role?->name === 'pic' && $event->team?->pic_user_id !== $user->id) {
            return response()->json(['message' => 'PIC hanya dapat mengubah event milik timnya.'], 403);
        }

        $validated = $this->validateEvent($request);

        $isPastOrFinished = in_array($event->status, ['completed', 'cancelled'], true)
            || Carbon::parse($event->event_date)->lt(Carbon::today());

        $teamChanged = (int) ($validated['team_id'] ?? 0) !== (int) ($event->team_id ?? 0);
        $personnelSubmitted = array_key_exists('personnel', $validated);

        if ($isPastOrFinished && $teamChanged) {
            return response()->json([
                'message' => 'Event lampau atau selesai tidak dapat diubah penugasan team-nya.',
            ], 422);
        }

        $event = DB::transaction(function () use ($request, $event, $validated, $isPastOrFinished, $teamChanged, $personnelSubmitted) {
            $dealer = ! empty($validated['dealer_id']) ? Dealer::find($validated['dealer_id']) : null;

            $event->update([
                ...collect($validated)->except('personnel')->toArray(),
                'dealer' => $dealer?->name ?? ($validated['dealer'] ?? $event->dealer),
                'custom_team_name' => null,
            ]);

            if ($personnelSubmitted && ! $isPastOrFinished) {
                $this->syncPersonnel($event, $validated['personnel'] ?? []);
                EventAssignmentLog::create([
                    'roadshow_event_id' => $event->id,
                    'team_id' => $event->team_id,
                    'changed_by' => $request->user()->id,
                    'action' => $teamChanged ? 'team_changed' : 'updated',
                    'description' => 'Penugasan personil diperbarui ('.count($validated['personnel'] ?? []).' personil).',
                    'snapshot' => $validated['personnel'] ?? [],
                ]);
            }

            return $event->load(['team', 'dealerRecord', 'personnel']);
        });

        return response()->json([
            'message' => 'Jadwal roadshow berhasil diperbarui.',
            'data' => $event,
        ]);
    }

    public function destroy(RoadshowEvent $event): JsonResponse
    {
        $event->delete();

        return response()->json(['message' => 'Jadwal roadshow berhasil dihapus.']);
    }

    public function attendanceStatus(Request $request, RoadshowEvent $event): JsonResponse
    {
        if (! $this->userCanAccessEvent($request->user(), $event)) {
            return response()->json(['message' => 'Anda tidak ditugaskan pada event ini.'], 403);
        }

        $allAttendances = $event->attendances()->with('members')->get();
        $event->load(['team.members', 'dealerRecord', 'personnel']);

        $assignedMembers = $event->personnel->isNotEmpty()
            ? $event->personnel->map(fn ($p) => [
                'team_member_id' => $p->team_member_id,
                'user_id' => $p->user_id,
                'name' => $p->name,
                'role' => $p->role,
                'phone' => $p->phone,
            ])
            : ($event->team?->members->map(fn ($m) => [
                'team_member_id' => $m->id,
                'user_id' => $m->user_id,
                'name' => $m->name,
                'role' => $m->role_in_team,
                'phone' => $m->phone,
            ]) ?? collect());

        $checkedInNames = collect();
        $checkedInMemberIds = collect();

        foreach ($allAttendances as $att) {
            if (! $att->check_in_at) {
                continue;
            }
            $checkedInNames->push(mb_strtolower(trim($att->personnel_name)));
            foreach ($att->members as $m) {
                if ($m->team_member_id) {
                    $checkedInMemberIds->push($m->team_member_id);
                }
                $checkedInNames->push(mb_strtolower(trim($m->name)));
            }
        }

        $membersWithStatus = $assignedMembers->map(function ($m) use ($checkedInMemberIds, $checkedInNames) {
            $isPresent = ($m['team_member_id'] && $checkedInMemberIds->contains($m['team_member_id']))
                || $checkedInNames->contains(mb_strtolower(trim($m['name'])));

            return [
                ...$m,
                'checked_in' => $isPresent,
            ];
        })->values();

        if ($request->user()->role?->name === 'member') {
            $membersWithStatus = $membersWithStatus
                ->where('user_id', $request->user()->id)
                ->values();
        }

        $myAttendance = $event->attendances()
            ->where('submitted_by', $request->user()->id)
            ->latest('check_in_at')
            ->first();

        $visibleAttendances = $request->user()->role?->name === 'member'
            ? $allAttendances->where('submitted_by', $request->user()->id)->values()
            : $allAttendances;
        $event->setRelation('attendances', $visibleAttendances);
        if ($request->user()->role?->name === 'member' && $event->team) {
            $event->team->setRelation('members', collect());
        }

        return response()->json([
            'event' => $event,
            'members' => $membersWithStatus,
            'has_attendance' => $allAttendances->isNotEmpty(),
            'active_attendance' => $myAttendance,
        ]);
    }

    public function triggerReminders(NotificationService $notificationService): JsonResponse
    {
        $result = $notificationService->processEventReminders();

        return response()->json([
            'message' => 'Pengecekan reminder & kelengkapan event selesai dijalankan.',
            'result' => $result,
        ]);
    }

    private function validateEvent(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'event_date' => ['required', 'date'],
            'start_time' => ['nullable', 'date_format:H:i,H:i:s'],
            'end_time' => ['nullable', 'date_format:H:i,H:i:s'],
            'team_id' => ['required', 'exists:teams,id'],
            'dealer_id' => ['required', 'exists:dealers,id'],
            'dealer' => ['nullable', 'string', 'max:150'],
            'area' => ['required', 'string', 'max:120'],
            'province' => ['required', 'string', 'max:120'],
            'province_id' => ['nullable', 'string', 'max:20'],
            'regency' => ['required', 'string', 'max:120'],
            'regency_id' => ['nullable', 'string', 'max:20'],
            'district' => ['required', 'string', 'max:120'],
            'district_id' => ['nullable', 'string', 'max:20'],
            'village' => ['required', 'string', 'max:120'],
            'village_id' => ['nullable', 'string', 'max:20'],
            'location_name' => ['required', 'string', 'max:255'],
            'address' => ['required', 'string'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'status' => ['nullable', 'in:scheduled,ongoing,completed,cancelled'],
            'notes' => ['nullable', 'string'],
            'personnel' => ['nullable', 'array'],
            'personnel.*.team_member_id' => ['nullable', 'exists:team_members,id'],
            'personnel.*.user_id' => ['nullable', 'exists:users,id'],
            'personnel.*.name' => ['required', 'string', 'max:150'],
            'personnel.*.role' => ['required', 'string', 'max:50'],
            'personnel.*.phone' => ['nullable', 'string', 'max:30'],
        ]);
    }

    private function syncPersonnel(RoadshowEvent $event, array $personnel): void
    {
        $event->personnel()->delete();

        foreach ($personnel as $item) {
            $event->personnel()->create([
                'team_member_id' => $item['team_member_id'] ?? null,
                'user_id' => $item['user_id'] ?? null,
                'name' => $item['name'],
                'role' => $item['role'],
                'phone' => $item['phone'] ?? null,
            ]);
        }
    }

    private function userCanAccessEvent($user, RoadshowEvent $event): bool
    {
        if (in_array($user->role?->name, ['super_admin', 'admin'], true)) {
            return true;
        }

        return $event->team?->pic_user_id === $user->id
            || ($event->team && $event->team->members()->where('user_id', $user->id)->exists())
            || $event->personnel()->where('user_id', $user->id)->exists();
    }
}
