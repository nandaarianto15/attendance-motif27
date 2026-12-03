<?php

namespace Tests\Feature;

use App\Models\ActivityReport;
use App\Models\Dealer;
use App\Models\RoadshowEvent;
use App\Models\Team;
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
        $loginRes = $this->postJson('/api/auth/login', [
            'email' => 'member.motif27@gmail.com',
            'password' => 'password',
        ]);
        $loginRes->assertOk()->assertJsonStructure(['token', 'user' => ['role', 'permissions', 'must_change_password']]);

        $memberToken = $loginRes->json('token');

        $this->withToken($memberToken)
            ->postJson('/api/events', [
                'name' => 'Unauthorized Event',
                'event_date' => now()->toDateString(),
                'area' => 'Bandung',
                'location_name' => 'Test',
            ])
            ->assertForbidden();

        $admin = User::where('email', 'admin.motif27@gmail.com')->firstOrFail();
        $team = Team::firstOrFail();
        $dealer = Dealer::firstOrFail();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/events', [
                'name' => 'Test Roadshow Event',
                'event_date' => now()->addDays(2)->toDateString(),
                'team_id' => $team->id,
                'dealer_id' => $dealer->id,
                'area' => 'Bandung Raya',
                'province' => 'Jawa Barat',
                'regency' => 'Kota Bandung',
                'district' => 'Coblong',
                'village' => 'Lebakgede',
                'location_name' => 'Lapangan Tegalega',
                'address' => 'Jl. Otto Iskandardinata, Bandung',
                'latitude' => -6.9355,
                'longitude' => 107.6033,
                'personnel' => [
                    ['name' => 'Budi Santoso', 'role' => 'PIC', 'phone' => '081234567892'],
                ],
            ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Test Roadshow Event')
            ->assertJsonPath('data.dealer_record.id', $dealer->id);

        // Past event cannot receive new personnel assignment
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/events', [
                'name' => 'Past Event Assignment',
                'event_date' => now()->subDays(3)->toDateString(),
                'team_id' => $team->id,
                'dealer_id' => $dealer->id,
                'area' => 'Bandung Raya',
                'province' => 'Jawa Barat',
                'regency' => 'Kota Bandung',
                'district' => 'Coblong',
                'village' => 'Lebakgede',
                'location_name' => 'Lapangan Tegalega',
                'address' => 'Jl. Otto Iskandardinata',
                'personnel' => [
                    ['name' => 'Budi Santoso', 'role' => 'PIC'],
                ],
            ])
            ->assertStatus(422);
    }

    public function test_dealer_crud_and_team_auto_account_with_phone_login(): void
    {
        $admin = User::where('email', 'admin.motif27@gmail.com')->firstOrFail();

        // Dealer CRUD
        $dealerRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/dealers', [
                'name' => 'Dealer Baru Nusantara',
                'pic_name' => 'Pak Joko',
                'phone' => '081122334455',
                'address' => 'Jl. Soekarno Hatta No. 10',
            ])
            ->assertCreated();
        $dealerId = $dealerRes->json('data.id');

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/dealers/{$dealerId}", [
                'name' => 'Dealer Nusantara Updated',
                'pic_name' => 'Pak Joko',
                'phone' => '081122334455',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Dealer Nusantara Updated');

        // PIC adds member -> auto account created with phone as initial password & must_change_password=true
        $picAlpha = User::where('email', 'pic.alpha.motif27@gmail.com')->firstOrFail();
        $teamAlpha = Team::where('code', 'M27-ALPHA')->firstOrFail();
        $teamBravo = Team::where('code', 'M27-BRAVO')->firstOrFail();

        $this->actingAs($picAlpha, 'sanctum')
            ->postJson("/api/teams/{$teamAlpha->id}/members", [
                'name' => 'Karyawan Baru',
                'role_in_team' => 'Sales',
                'phone' => '089988776655',
            ])
            ->assertCreated();

        // PIC cannot add member to team they don't lead
        $this->actingAs($picAlpha, 'sanctum')
            ->postJson("/api/teams/{$teamBravo->id}/members", [
                'name' => 'Unauthorized Member',
                'role_in_team' => 'Sales',
                'phone' => '089988776656',
            ])
            ->assertForbidden();

        // Duplicate phone rejected
        $this->actingAs($picAlpha, 'sanctum')
            ->postJson("/api/teams/{$teamAlpha->id}/members", [
                'name' => 'Duplikat HP',
                'role_in_team' => 'Sales',
                'phone' => '089988776655',
            ])
            ->assertStatus(422);

        // Login using phone number & initial password (phone)
        $phoneLogin = $this->postJson('/api/auth/login', [
            'email' => '089988776655',
            'password' => '089988776655',
        ]);
        $phoneLogin->assertOk()
            ->assertJsonPath('user.must_change_password', true)
            ->assertJsonPath('user.role.name', 'member');

        $token = $phoneLogin->json('token');

        // Reset guard so Sanctum authenticates via the new member's Bearer token
        $this->app['auth']->forgetGuards();

        // Change password clears must_change_password
        $this->withToken($token)
            ->postJson('/api/auth/change-password', [
                'password' => 'newsecret123',
                'password_confirmation' => 'newsecret123',
            ])
            ->assertOk()
            ->assertJsonPath('user.must_change_password', false);

        // Team history endpoint
        $this->actingAs($picAlpha, 'sanctum')
            ->getJson("/api/teams/{$teamAlpha->id}/history")
            ->assertOk()
            ->assertJsonStructure(['team', 'events', 'assignment_logs']);
    }

    public function test_attendance_checkin_authoritative_user_and_duplicate_prevention(): void
    {
        Storage::fake('public');

        $pic = User::where('email', 'pic.alpha.motif27@gmail.com')->firstOrFail();
        $team = Team::where('code', 'M27-ALPHA')->firstOrFail();
        $dealer = Dealer::firstOrFail();

        $event = RoadshowEvent::create([
            'event_code' => 'RDS-TEST-' . uniqid(),
            'name' => 'Test Attendance Event',
            'event_date' => now()->toDateString(),
            'start_time' => '09:00',
            'end_time' => '17:00',
            'team_id' => $team->id,
            'dealer_id' => $dealer->id,
            'dealer' => $dealer->name,
            'area' => 'Bandung Raya',
            'province' => 'Jawa Barat',
            'regency' => 'Kota Bandung',
            'district' => 'Coblong',
            'village' => 'Lebakgede',
            'location_name' => 'Taman Cikapayang',
            'address' => 'Jl. Ir. H. Juanda',
            'latitude' => -6.89811,
            'longitude' => 107.61264,
            'status' => 'scheduled',
        ]);

        $this->actingAs($pic, 'sanctum')
            ->getJson("/api/events/{$event->id}/attendance-status")
            ->assertOk()
            ->assertJsonStructure(['event', 'members', 'has_attendance']);

        $photo = UploadedFile::fake()->image('checkin.jpg', 800, 600);

        $response = $this->actingAs($pic, 'sanctum')
            ->post('/api/attendances/check-in', [
                'roadshow_event_id' => $event->id,
                'team_id' => $event->team_id,
                'area' => $event->area,
                'location_name' => $event->location_name,
                'personnel_name' => 'Spoofed Name Attempt', // Should be ignored!
                'latitude' => -6.89811,
                'longitude' => 107.61264,
                'photo' => $photo,
                'members' => json_encode([
                    ['name' => 'Budi Santoso', 'role' => 'PIC'],
                    ['name' => 'Andi Kurniawan', 'role' => 'Sales'],
                ]),
                'client_reported_at' => now()->toIso8601String(),
            ]);

        $response->assertCreated()
            ->assertJsonPath('data.personnel_name', $pic->name);

        // Duplicate check-in for same event & team must fail with 409
        $photo2 = UploadedFile::fake()->image('checkin2.jpg', 800, 600);
        $this->actingAs($pic, 'sanctum')
            ->post('/api/attendances/check-in', [
                'roadshow_event_id' => $event->id,
                'team_id' => $event->team_id,
                'area' => $event->area,
                'location_name' => $event->location_name,
                'latitude' => -6.89811,
                'longitude' => 107.61264,
                'photo' => $photo2,
                'members' => json_encode([['name' => 'Andi Kurniawan', 'role' => 'Sales']]),
            ])
            ->assertStatus(409);
    }

    public function test_activity_report_monitoring_recap_and_exports(): void
    {
        $admin = User::where('email', 'admin.motif27@gmail.com')->firstOrFail();
        $report = ActivityReport::firstOrFail();

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/monitoring')
            ->assertOk()
            ->assertJsonStructure([
                'summary' => ['total_present_personnel', 'total_absent_personnel', 'attendance_rate', 'total_late'],
                'attendance_recap',
                'by_area',
                'events',
            ]);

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

    public function test_dashboard_performance_metrics_and_period_filters(): void
    {
        $admin = User::where('email', 'admin.motif27@gmail.com')->firstOrFail();

        foreach (['daily', 'weekly', 'monthly'] as $period) {
            $this->actingAs($admin, 'sanctum')
                ->getJson("/api/dashboard?period={$period}")
                ->assertOk()
                ->assertJsonStructure([
                    'performance' => [
                        '*' => [
                            'period',
                            'full_period',
                            'visitors',
                            'motorkux',
                            'service',
                            'hot_prospect',
                            'deals',
                            'sales',
                            'qr_scans',
                            'test_rides',
                        ],
                    ],
                    'performance_meta' => ['period', 'granularity', 'date_from', 'date_to', 'has_data'],
                ]);
        }

        $from = now()->subDays(15)->toDateString();
        $to = now()->toDateString();
        $this->actingAs($admin, 'sanctum')
            ->getJson("/api/dashboard?period=custom&date_from={$from}&date_to={$to}")
            ->assertOk()
            ->assertJsonPath('performance_meta.period', 'custom')
            ->assertJsonPath('performance_meta.date_from', $from)
            ->assertJsonPath('performance_meta.date_to', $to);
    }
}
