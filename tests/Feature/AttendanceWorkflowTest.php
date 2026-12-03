<?php

namespace Tests\Feature;

use App\Models\Attendance;
use App\Models\Permission;
use App\Models\RoadshowEvent;
use App\Models\Role;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AttendanceWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_multiple_assigned_users_can_check_in_to_one_event_and_checkout_keeps_event_ongoing(): void
    {
        Storage::fake('public');
        $this->mock(NotificationService::class, function ($mock) {
            $mock->shouldReceive('notifyUsers')->times(3);
        });

        [$admin, $event, $team] = $this->makeEvent();

        $firstMember = $this->makeTeamMember($team, 'First Member');
        $secondMember = $this->makeTeamMember($team, 'Second Member');
        $this->assertTrue($admin->hasPermission('attendance.submit'));
        $this->assertTrue($admin->is_active);
        $this->assertTrue($firstMember->user->hasPermission('attendance.submit'));
        $this->assertTrue($event->team()->first()->members()->where('user_id', $firstMember->user_id)->where('is_active', true)->exists());
        $this->assertTrue($firstMember->user->is_active);

        $this->actingAs($admin, 'sanctum')->postJson('/api/attendances/check-in', $this->checkInPayload(
            $event,
            [['team_member_id' => $firstMember->id, 'name' => $firstMember->name, 'role' => 'Sales']]
        ))->assertCreated();

        $memberCheckIn = $this->actingAs($firstMember->user, 'sanctum')
            ->postJson('/api/attendances/check-in', $this->checkInPayload($event));
        $this->assertSame(201, $memberCheckIn->getStatusCode(), $memberCheckIn->getContent());

        $memberAttendance = Attendance::where('submitted_by', $firstMember->user_id)->firstOrFail();
        $this->actingAs($firstMember->user, 'sanctum')->postJson(
            "/api/attendances/{$memberAttendance->id}/check-out",
            [
                'latitude' => -6.2,
                'longitude' => 106.8,
                'photo' => $this->validImage(),
            ]
        )->assertOk();

        $this->assertSame('ongoing', $event->fresh()->status);

        $this->actingAs($secondMember->user, 'sanctum')->postJson('/api/attendances/check-in', $this->checkInPayload($event))
            ->assertCreated();

        $this->assertDatabaseCount('attendances', 3);
    }

    public function test_member_event_detail_does_not_include_other_users_attendance_photos(): void
    {
        Storage::fake('public');
        $this->mock(NotificationService::class, function ($mock) {
            $mock->shouldReceive('notifyUsers')->once();
        });

        [$admin, $event, $team] = $this->makeEvent();
        $member = $this->makeTeamMember($team, 'Assigned Member');

        $this->actingAs($admin)->postJson('/api/attendances/check-in', $this->checkInPayload(
            $event,
            [['team_member_id' => $member->id, 'name' => $member->name, 'role' => 'Sales']]
        ))->assertCreated();

        $eventViewPermission = Permission::create(['name' => 'events.view', 'group' => 'Events']);
        $member->user->role->permissions()->attach($eventViewPermission);

        $response = $this->actingAs($member->user)->getJson("/api/events/{$event->id}")->assertOk();

        $this->assertSame([], $response->json('data.attendances'));
    }

    private function makeEvent(): array
    {
        $permission = Permission::create(['name' => 'attendance.submit', 'group' => 'Attendance']);
        $viewPermission = Permission::create(['name' => 'attendance.view', 'group' => 'Attendance']);
        $adminRole = Role::create(['name' => 'admin', 'display_name' => 'Admin']);
        $memberRole = Role::create(['name' => 'member', 'display_name' => 'Member']);
        $memberRole->permissions()->attach([$permission->id, $viewPermission->id]);
        $adminRole->permissions()->attach([$permission->id, $viewPermission->id]);

        $admin = User::factory()->create([
            'role_id' => $adminRole->id,
            'is_active' => true,
        ]);
        $team = Team::create([
            'name' => 'Team Alpha',
            'code' => 'TEAM-A',
            'is_active' => true,
        ]);
        $event = RoadshowEvent::create([
            'event_code' => 'RDS-TEST',
            'name' => 'Active Roadshow',
            'event_date' => now()->toDateString(),
            'start_time' => '00:00:00',
            'end_time' => '23:59:59',
            'team_id' => $team->id,
            'area' => 'Jakarta',
            'location_name' => 'Test Venue',
            'status' => 'scheduled',
            'latitude' => -6.2,
            'longitude' => 106.8,
        ]);

        return [$admin, $event, $team];
    }

    private function makeTeamMember(Team $team, string $name): TeamMember
    {
        $memberRole = Role::where('name', 'member')->firstOrFail();
        $user = User::factory()->create([
            'name' => $name,
            'role_id' => $memberRole->id,
        ]);

        return $team->members()->create([
            'user_id' => $user->id,
            'name' => $name,
            'role_in_team' => 'Sales',
            'is_active' => true,
        ]);
    }

    private function checkInPayload(RoadshowEvent $event, ?array $members = null): array
    {
        $payload = [
            'roadshow_event_id' => $event->id,
            'area' => $event->area,
            'location_name' => $event->location_name,
            'latitude' => -6.2,
            'longitude' => 106.8,
            'photo' => $this->validImage(),
        ];

        if ($members !== null) {
            $payload['members'] = json_encode($members);
        }

        return $payload;
    }

    private function validImage(): UploadedFile
    {
        $content = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pWQAAAAASUVORK5CYII=');

        return UploadedFile::fake()->createWithContent('attendance.png', $content);
    }
}
