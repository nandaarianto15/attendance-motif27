<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Dealer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DealerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Dealer::withCount('events');

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('pic_name', 'like', "%{$search}%")
                    ->orWhere('contact_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('address', 'like', "%{$search}%");
            });
        }

        if ($request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        return response()->json([
            'data' => $query->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255', 'unique:dealers,name'],
            'pic_name' => ['nullable', 'string', 'max:150'],
            'contact_name' => ['nullable', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'address' => ['nullable', 'string'],
            'is_active' => ['boolean'],
        ]);

        $dealer = Dealer::create($validated);

        return response()->json([
            'message' => 'Dealer berhasil ditambahkan.',
            'data' => $dealer->loadCount('events'),
        ], 201);
    }

    public function show(Dealer $dealer): JsonResponse
    {
        $dealer->load(['events' => fn ($q) => $q->latest('event_date')->limit(20)])->loadCount('events');

        return response()->json(['data' => $dealer]);
    }

    public function update(Request $request, Dealer $dealer): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255', 'unique:dealers,name,' . $dealer->id],
            'pic_name' => ['nullable', 'string', 'max:150'],
            'contact_name' => ['nullable', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'address' => ['nullable', 'string'],
            'is_active' => ['boolean'],
        ]);

        $dealer->update($validated);

        // Keep denormalized label in sync for existing reports/events
        $dealer->events()->update(['dealer' => $dealer->name]);

        return response()->json([
            'message' => 'Data dealer berhasil diperbarui.',
            'data' => $dealer->loadCount('events'),
        ]);
    }

    public function destroy(Dealer $dealer): JsonResponse
    {
        if ($dealer->events()->exists()) {
            return response()->json([
                'message' => 'Dealer masih terhubung dengan jadwal event. Nonaktifkan saja jika tidak digunakan.',
            ], 422);
        }

        $dealer->delete();

        return response()->json(['message' => 'Dealer berhasil dihapus.']);
    }
}
