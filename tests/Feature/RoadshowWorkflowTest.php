<?php

namespace Tests\Feature;

use App\Models\ActivityReport;
use App\Models\RoadshowEvent;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class RoadshowWorkflowTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_login_and_rbac_enforcement(): void
    {
        // Login as member
        $loginRes = $this->postJson('/api/auth/login', [
            'email' => 'member@honda-roadshow.id',
            'password' => 'password',
        ]);
        $loginRes->assertOk()->assertJsonStructure(['token', 'user' => ['role', 'permissions']]);

        $memberToken = $loginRes->json('token');

        // Member cannot create event (403)
        $this->withToken($memberToken)
            ->postJson('/api/events', [
                'name' => 'Unauthorized Event',
                'event_date' => now()->toDateString(),
                'area' => 'Bandung',
                'location_name' => 'Test',
            ])
            ->assertForbidden();

        // Admin can create event
        $admin = User::where('email', 'admin@honda-roadshow.id')->firstOrFail();
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/events', [
                'name' => 'Test Roadshow Event',
                'event_date' => now()->addDays(2)->toDateString(),
                'area' => 'Bandung Raya',
                'location_name' => 'Lapangan Tegalega',
                'latitude' => -6.9355,
                'longitude' => 107.6033,
            ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Test Roadshow Event');
    }

    public function test_attendance_checkin_with_watermark_and_duplicate_prevention(): void
    {
        Storage::fake('public');

        $pic = User::where('email', 'pic@honda-roadshow.id')->firstOrFail();
        $event = RoadshowEvent::where('event_code', 'RDS-202612-003')->firstOrFail();

        $photo = UploadedFile::fake()->image('checkin.jpg', 800, 600);

        $response = $this->actingAs($pic, 'sanctum')
            ->post('/api/attendances/check-in', [
                'roadshow_event_id' => $event->id,
                'team_id' => $event->team_id,
                'area' => $event->area,
                'location_name' => $event->location_name,
                'personnel_name' => 'Budi Santoso',
                'latitude' => -6.89811,
                'longitude' => 107.61264,
                'photo' => $photo,
                'members' => json_encode([
                    ['name' => 'Budi Santoso', 'role' => 'PIC'],
                    ['name' => 'Andi Kurniawan', 'role' => 'Sales'],
                ]),
                'client_reported_at' => now()->toIso8601String(),
            ]);

        $response->assertCreated();

        // Duplicate check-in for same event & team must fail with 409
        $photo2 = UploadedFile::fake()->image('checkin2.jpg', 800, 600);
        $this->actingAs($pic, 'sanctum')
            ->post('/api/attendances/check-in', [
                'roadshow_event_id' => $event->id,
                'team_id' => $event->team_id,
                'area' => $event->area,
                'location_name' => $event->location_name,
                'personnel_name' => 'Andi Kurniawan',
                'latitude' => -6.89811,
                'longitude' => 107.61264,
                'photo' => $photo2,
                'members' => json_encode([['name' => 'Andi Kurniawan', 'role' => 'Sales']]),
            ])
            ->assertStatus(409);
    }

    public function test_activity_report_and_exports(): void
    {
        $admin = User::where('email', 'admin@honda-roadshow.id')->firstOrFail();
        $report = ActivityReport::firstOrFail();

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/reports')
            ->assertOk();

        $this->actingAs($admin, 'sanctum')
            ->get("/api/reports/{$report->id}/export/pdf")
            ->assertOk();

        $this->actingAs($admin, 'sanctum')
            ->get("/api/reports/{$report->id}/export/excel")
            ->assertOk();

        $this->actingAs($admin, 'sanctum')
            ->get('/api/monitoring/export/pdf')
            ->assertOk();

        $this->actingAs($admin, 'sanctum')
            ->get('/api/monitoring/export/excel')
            ->assertOk();
    }
}
