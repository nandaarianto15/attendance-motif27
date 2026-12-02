<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\WhatsappLog;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $notifications = AppNotification::with('event:id,event_code,name,event_date')
            ->where('user_id', $user->id)
            ->latest()
            ->limit(40)
            ->get();

        $unreadCount = AppNotification::where('user_id', $user->id)
            ->whereNull('read_at')
            ->count();

        $whatsappLogs = in_array($user->role?->name, ['super_admin', 'admin'], true)
            ? WhatsappLog::latest()->limit(15)->get()
            : [];

        return response()->json([
            'unread_count' => $unreadCount,
            'notifications' => $notifications,
            'whatsapp_logs' => $whatsappLogs,
            'whatsapp_enabled' => filter_var(config('services.whatsapp.enabled', false), FILTER_VALIDATE_BOOLEAN),
        ]);
    }

    public function markRead(Request $request, AppNotification $notification): JsonResponse
    {
        if ($notification->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $notification->update(['read_at' => now()]);

        return response()->json(['message' => 'Notifikasi ditandai sudah dibaca.']);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        AppNotification::where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json(['message' => 'Semua notifikasi ditandai sudah dibaca.']);
    }

    public function runReminders(NotificationService $notificationService): JsonResponse
    {
        $result = $notificationService->processEventReminders();

        return response()->json([
            'message' => 'Reminder otomatis berhasil dijalankan.',
            'result' => $result,
        ]);
    }
}
