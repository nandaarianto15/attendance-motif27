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

    public function test_member_attendance_scoping_assignable_filter_and_team_multi_assign(): void
    {
        Storage::fake('public');

        $admin = User::where('email', 'admin.motif27@gmail.com')->firstOrFail();
        $member = User::where('email', 'member.motif27@gmail.com')->firstOrFail();
        $picBravo = User::where('email', 'pic.bravo.motif27@gmail.com')->firstOrFail();
        $teamAlpha = Team::where('code', 'M27-ALPHA')->firstOrFail();
        $teamBravo = Team::where('code', 'M27-BRAVO')->firstOrFail();
        $dealer = Dealer::firstOrFail();

        // 1. Create team with multiple members assigned at once (deduplicated)
        $teamRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/teams', [
                'name' => 'Team Multi Assign Test',
                'code' => 'M27-' . substr(uniqid(), -6),
                'area' => 'Bandung',
                'pic_user_id' => $picBravo->id,
                'member_user_ids' => [$member->id, $picBravo->id],
            ])
            ->assertCreated();
        $this->assertCount(2, $teamRes->json('data.members'));

        // 2. Assignable events for member only include ongoing/upcoming events assigned to member
        $evAssigned = RoadshowEvent::create([
            'event_code' => 'RDS-MBR-1-' . uniqid(),
            'name' => 'Event Assigned Today',
            'event_date' => now()->toDateString(),
            'start_time' => '09:00',
            'end_time' => '17:00',
            'team_id' => $teamAlpha->id,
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

        $evOtherTeam = RoadshowEvent::create([
            'event_code' => 'RDS-OTH-1-' . uniqid(),
            'name' => 'Event Other Team',
            'event_date' => now()->toDateString(),
            'start_time' => '09:00',
            'end_time' => '17:00',
            'team_id' => $teamBravo->id,
            'dealer_id' => $dealer->id,
            'dealer' => $dealer->name,
            'area' => 'Garut',
            'province' => 'Jawa Barat',
            'regency' => 'Kabupaten Garut',
            'district' => 'Tarogong Kidul',
            'village' => 'Jayaraga',
            'location_name' => 'Lapangan Kerkhof',
            'address' => 'Jl. Merdeka',
            'status' => 'scheduled',
        ]);

        $evCompleted = RoadshowEvent::create([
            'event_code' => 'RDS-CMP-1-' . uniqid(),
            'name' => 'Event Completed',
            'event_date' => now()->toDateString(),
            'team_id' => $teamAlpha->id,
            'dealer_id' => $dealer->id,
            'area' => 'Bandung',
            'location_name' => 'Bandung',
            'status' => 'completed',
        ]);

        $assignableIds = collect(
            $this->actingAs($member, 'sanctum')
                ->getJson('/api/events?all=1&assignable_only=1')
                ->assertOk()
                ->json('data')
        )->pluck('id')->all();

        $this->assertContains($evAssigned->id, $assignableIds);
        $this->assertNotContains($evOtherTeam->id, $assignableIds);
        $this->assertNotContains($evCompleted->id, $assignableIds);

        // 3. Member cannot check-in to unassigned event (403) or completed event (422)
        $this->actingAs($member, 'sanctum')
            ->post('/api/attendances/check-in', [
                'roadshow_event_id' => $evOtherTeam->id,
                'area' => 'Garut',
                'location_name' => 'Kerkhof',
                'latitude' => -7.2,
                'longitude' => 107.89,
                'photo' => UploadedFile::fake()->image('m1.jpg'),
            ])
            ->assertForbidden();

        $this->actingAs($member, 'sanctum')
            ->post('/api/attendances/check-in', [
                'roadshow_event_id' => $evCompleted->id,
                'area' => 'Bandung',
                'location_name' => 'Bandung',
                'latitude' => -6.9,
                'longitude' => 107.6,
                'photo' => UploadedFile::fake()->image('m2.jpg'),
            ])
            ->assertStatus(422);

        // 4. Member can check-in to assigned event & dashboard returns member_summary
        $this->actingAs($member, 'sanctum')
            ->post('/api/attendances/check-in', [
                'roadshow_event_id' => $evAssigned->id,
                'team_id' => $teamAlpha->id,
                'area' => $evAssigned->area,
                'location_name' => $evAssigned->location_name,
                'latitude' => -6.89811,
                'longitude' => 107.61264,
                'photo' => UploadedFile::fake()->image('member-checkin.jpg'),
            ])
            ->assertCreated()
            ->assertJsonPath('data.personnel_name', $member->name);

        $this->actingAs($member, 'sanctum')
            ->getJson('/api/dashboard?stat_period=weekly')
            ->assertOk()
            ->assertJsonStructure([
                'member_summary' => ['stat_period', 'present_count', 'late_count', 'recent_attendances', 'recent_reports'],
            ]);
    }

    public function test_quick_register_member_login_and_rbac_idor_protection(): void
    {
        $admin = User::where('email', 'admin.motif27@gmail.com')->firstOrFail();
        $picAlpha = User::where('email', 'pic.alpha.motif27@gmail.com')->firstOrFail();
        $member = User::where('email', 'member.motif27@gmail.com')->firstOrFail();
        $teamBravo = Team::where('code', 'M27-BRAVO')->firstOrFail();

        // 1. Quick register member from team assignment
        $regRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/teams/quick-register-member', [
                'name' => 'Quick Registered Sales',
                'phone' => '087711223344',
                'position' => 'Sales',
            ])
            ->assertCreated()
            ->assertJsonPath('data.role.name', 'member')
            ->assertJsonPath('data.email', 'member.087711223344@gmail.com');

        // Duplicate phone must fail
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/teams/quick-register-member', [
                'name' => 'Duplicate Phone',
                'phone' => '087711223344',
            ])
            ->assertStatus(422);

        // New member can login using phone number with initial password = phone
        $this->postJson('/api/auth/login', [
            'email' => '087711223344',
            'password' => '087711223344',
        ])
            ->assertOk()
            ->assertJsonPath('user.must_change_password', true)
            ->assertJsonPath('user.role.name', 'member');

        // New member can also login using generated email
        $this->postJson('/api/auth/login', [
            'email' => 'member.087711223344@gmail.com',
            'password' => '087711223344',
        ])->assertOk();

        // 2. RBAC & IDOR checks
        $this->actingAs($member, 'sanctum')->getJson('/api/users')->assertForbidden();
        $this->actingAs($member, 'sanctum')->getJson('/api/teams/available-users')->assertForbidden();
        $this->actingAs($member, 'sanctum')->postJson('/api/teams/quick-register-member', [
            'name' => 'Hack',
            'phone' => '081111111111',
        ])->assertForbidden();
        $this->actingAs($member, 'sanctum')->getJson("/api/teams/{$teamBravo->id}")->assertForbidden();
        $this->actingAs($member, 'sanctum')->getJson("/api/teams/{$teamBravo->id}/history")->assertForbidden();

        // PIC Alpha cannot access Team Bravo details or history
        $this->actingAs($picAlpha, 'sanctum')->getJson("/api/teams/{$teamBravo->id}")->assertForbidden();
        $this->actingAs($picAlpha, 'sanctum')->getJson("/api/teams/{$teamBravo->id}/history")->assertForbidden();

        // Member cannot view or export another team's ActivityReport (seeded report belongs to picAlpha/picBravo)
        $otherReport = ActivityReport::firstOrFail();
        $this->actingAs($member, 'sanctum')->getJson("/api/reports/{$otherReport->id}")->assertForbidden();
        $this->actingAs($member, 'sanctum')->get("/api/reports/{$otherReport->id}/export/pdf")->assertForbidden();

        // 3. Dependent region endpoints return real Indonesian region lists
        $provRes = $this->actingAs($admin, 'sanctum')->getJson('/api/regions/provinces')->assertOk()->assertJsonStructure(['data' => [['id', 'name']]]);
        $provId = $provRes->json('data.0.id');
        $regRes = $this->actingAs($admin, 'sanctum')->getJson("/api/regions/regencies/{$provId}")->assertOk()->assertJsonStructure(['data' => [['id', 'name']]]);
        $regId = $regRes->json('data.0.id');
        $distRes = $this->actingAs($admin, 'sanctum')->getJson("/api/regions/districts/{$regId}")->assertOk()->assertJsonStructure(['data' => [['id', 'name']]]);
        $distId = $distRes->json('data.0.id');
        $this->actingAs($admin, 'sanctum')->getJson("/api/regions/villages/{$distId}")->assertOk()->assertJsonStructure(['data' => [['id', 'name']]]);
    }
}
