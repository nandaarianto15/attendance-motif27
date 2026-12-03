<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\RoadshowEvent;
use App\Models\User;
use App\Models\WhatsappLog;
use Carbon\Carbon;
use Illuminate\Support\Facades\Http;

class NotificationService
{
    public function notifyUsers(
        iterable $users,
        string $type,
        string $title,
        string $message,
        ?RoadshowEvent $event = null,
        array $data = []
    ): void {
        foreach ($users as $user) {
            AppNotification::create([
                'user_id' => $user->id,
                'roadshow_event_id' => $event?->id,
                'type' => $type,
                'title' => $title,
                'message' => $message,
                'data' => $data,
            ]);

            if ($user->phone) {
                $this->queueOrSendWhatsapp($user->phone, $user->name, $type, $title."\n".$message, $event);
            }
        }
    }

    /**
     * Future-ready WhatsApp integration abstraction.
     * Logs every outgoing message and dispatches via HTTP when WHATSAPP_ENABLED=true.
     */
    public function queueOrSendWhatsapp(
        string $phone,
        ?string $recipientName,
        string $type,
        string $message,
        ?RoadshowEvent $event = null
    ): WhatsappLog {
        $enabled = filter_var(config('services.whatsapp.enabled', false), FILTER_VALIDATE_BOOLEAN);
        $apiUrl = config('services.whatsapp.api_url');
        $apiToken = config('services.whatsapp.api_token');

        $log = WhatsappLog::create([
            'roadshow_event_id' => $event?->id,
            'recipient_name' => $recipientName,
            'recipient_phone' => $phone,
            'message' => $message,
            'type' => $type,
            'status' => $enabled ? 'queued' : 'disabled',
        ]);

        if ($enabled && $apiUrl && $apiToken) {
            try {
                $response = Http::withToken($apiToken)
                    ->timeout(10)
                    ->post($apiUrl, [
                        'target' => $phone,
                        'message' => $message,
                    ]);

                $log->update([
                    'status' => $response->successful() ? 'sent' : 'failed',
                    'provider_response' => $response->body(),
                    'sent_at' => $response->successful() ? now() : null,
                ]);
            } catch (\Throwable $e) {
                $log->update([
                    'status' => 'failed',
                    'provider_response' => $e->getMessage(),
                ]);
            }
        }

        return $log;
    }

    /**
     * Check upcoming events and send H-7, H-3, H-1, H-0 reminders + incomplete info alerts.
     */
    public function processEventReminders(): array
    {
        $today = Carbon::today();
        $adminsAndPics = User::whereHas('role', function ($q) {
            $q->whereIn('name', ['super_admin', 'admin', 'pic']);
        })->where('is_active', true)->get();

        $events = RoadshowEvent::with(['team.pic', 'personnel'])
            ->whereIn('status', ['scheduled', 'ongoing'])
            ->whereDate('event_date', '>=', $today)
            ->whereDate('event_date', '<=', $today->copy()->addDays(7))
            ->get();

        $sentCount = 0;

        foreach ($events as $event) {
            $daysUntil = (int) $today->diffInDays(Carbon::parse($event->event_date)->startOfDay(), false);

            $recipients = $this->resolveEventRecipients($event, $adminsAndPics);

            // H-7, H-3, H-1, H-0 reminders
            $reminderMap = [
                7 => ['column' => 'reminder_h7_sent_at', 'type' => 'reminder_h7', 'label' => 'H-7'],
                3 => ['column' => 'reminder_h3_sent_at', 'type' => 'reminder_h3', 'label' => 'H-3'],
                1 => ['column' => 'reminder_h1_sent_at', 'type' => 'reminder_h1', 'label' => 'H-1'],
                0 => ['column' => 'reminder_h0_sent_at', 'type' => 'reminder_h0', 'label' => 'Hari H'],
            ];

            if (isset($reminderMap[$daysUntil])) {
                $cfg = $reminderMap[$daysUntil];
                if ($event->{$cfg['column']} === null) {
                    $title = "Reminder {$cfg['label']}: {$event->name}";
                    $message = "Jadwal roadshow {$event->name} di {$event->location_name} ({$event->area}) akan berlangsung pada "
                        .Carbon::parse($event->event_date)->format('d M Y')
                        .($event->start_time ? ' pukul '.Carbon::parse($event->start_time)->format('H:i:s') : '').'.';

                    $this->notifyUsers($recipients, $cfg['type'], $title, $message, $event, [
                        'days_until' => $daysUntil,
                    ]);

                    $event->update([$cfg['column'] => now()]);
                    $sentCount++;
                }
            }

            // Incomplete event information alert within 7 days before event
            if (! $event->is_complete && $event->incomplete_notified_at === null) {
                $missingList = implode(', ', $event->missing_fields);
                $title = "Lengkapi Data Event: {$event->name}";
                $message = "Event {$event->name} ({$event->event_date->format('d M Y')}) belum memiliki informasi lengkap: {$missingList}. Mohon segera lengkapi sebelum hari H.";

                $this->notifyUsers($recipients, 'incomplete_event', $title, $message, $event, [
                    'missing_fields' => $event->missing_fields,
                ]);

                $event->update(['incomplete_notified_at' => now()]);
                $sentCount++;
            }
        }

        return ['processed_events' => $events->count(), 'notifications_dispatched' => $sentCount];
    }

    private function resolveEventRecipients(RoadshowEvent $event, $adminsAndPics)
    {
        $userIds = collect();

        foreach ($adminsAndPics as $u) {
            if (in_array($u->role?->name, ['super_admin', 'admin'], true)) {
                $userIds->push($u->id);
            }
        }

        if ($event->team?->pic_user_id) {
            $userIds->push($event->team->pic_user_id);
        }

        foreach ($event->personnel as $person) {
            if ($person->user_id) {
                $userIds->push($person->user_id);
            }
        }

        return User::whereIn('id', $userIds->unique())->where('is_active', true)->get();
    }
}
