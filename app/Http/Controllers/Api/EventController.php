<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RoadshowEvent;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class EventController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = RoadshowEvent::with(['team.pic', 'personnel', 'attendances', 'activityReport']);

        // RBAC scope
        if (!in_array($user->role?->name, ['super_admin', 'admin'], true)) {
            $query->where(function ($q) use ($user) {
                $q->whereHas('team', fn ($t) => $t->where('pic_user_id', $user->id))
                    ->orWhereHas('team.members', fn ($m) => $m->where('user_id', $user->id))
                    ->orWhereHas('personnel', fn ($p) => $p->where('user_id', $user->id));
            });
        }

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('event_code', 'like', "%{$search}%")
                    ->orWhere('location_name', 'like', "%{$search}%")
                    ->orWhere('dealer', 'like', "%{$search}%")
                    ->orWhere('area', 'like', "%{$search}%");
            });
        }

        if ($area = $request->string('area')->toString()) {
            $query->where('area', $area);
        }

        if ($teamId = $request->integer('team_id')) {
            $query->where('team_id', $teamId);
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

        $event = DB::transaction(function () use ($validated, $request) {
            $code = 'RDS-' . now()->format('Ym') . '-' . strtoupper(Str::random(4));
            $event = RoadshowEvent::create([
                ...collect($validated)->except('personnel')->toArray(),
                'event_code' => $code,
                'created_by' => $request->user()->id,
            ]);

            if (!empty($validated['personnel'])) {
                $this->syncPersonnel($event, $validated['personnel']);
            }

            return $event->load(['team', 'personnel']);
        });

        return response()->json([
            'message' => 'Jadwal roadshow berhasil dibuat.',
            'data' => $event,
        ], 201);
    }

    public function show(RoadshowEvent $event): JsonResponse
    {
        $event->load(['team.members', 'personnel', 'attendances.members', 'activityReport.photos', 'creator']);

        return response()->json(['data' => $event]);
    }

    public function update(Request $request, RoadshowEvent $event): JsonResponse
    {
        $user = $request->user();
        if ($user->role?->name === 'pic' && $event->team?->pic_user_id !== $user->id) {
            return response()->json(['message' => 'PIC hanya dapat mengubah event milik timnya.'], 403);
        }

        $validated = $this->validateEvent($request, $event->id);

        $event = DB::transaction(function () use ($event, $validated) {
            $event->update(collect($validated)->except('personnel')->toArray());

            if (array_key_exists('personnel', $validated)) {
                $this->syncPersonnel($event, $validated['personnel'] ?? []);
            }

            return $event->load(['team', 'personnel']);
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

    public function triggerReminders(NotificationService $notificationService): JsonResponse
    {
        $result = $notificationService->processEventReminders();

        return response()->json([
            'message' => 'Pengecekan reminder & kelengkapan event selesai dijalankan.',
            'result' => $result,
        ]);
    }

    private function validateEvent(Request $request, ?int $ignoreId = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'event_date' => ['required', 'date'],
            'start_time' => ['nullable', 'string', 'max:20'],
            'end_time' => ['nullable', 'string', 'max:20'],
            'team_id' => ['nullable', 'exists:teams,id'],
            'custom_team_name' => ['nullable', 'string', 'max:150'],
            'dealer' => ['nullable', 'string', 'max:150'],
            'area' => ['required', 'string', 'max:120'],
            'location_name' => ['required', 'string', 'max:255'],
            'district' => ['nullable', 'string', 'max:120'],
            'regency' => ['nullable', 'string', 'max:120'],
            'address' => ['nullable', 'string'],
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
}
