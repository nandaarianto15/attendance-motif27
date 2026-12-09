<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class ProfileUpdateTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_authenticated_user_can_update_own_profile_without_changing_privileges(): void
    {
        $user = User::where('email', 'member.motif27@gmail.com')->firstOrFail();
        $originalRoleId = $user->role_id;
        $adminRoleId = User::where('email', 'admin.motif27@gmail.com')->value('role_id');
        $updatedPhone = fake()->unique()->numerify('08##########');

        $this->actingAs($user, 'sanctum')
            ->putJson('/api/auth/profile', [
                'name' => 'Member Updated',
                'email' => 'member.updated@example.test',
                'phone' => $updatedPhone,
                'position' => 'Sales Lapangan',
                'role_id' => $adminRoleId,
                'is_active' => false,
            ])
            ->assertOk()
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.name', 'Member Updated')
            ->assertJsonPath('user.email', 'member.updated@example.test')
            ->assertJsonPath('user.phone', $updatedPhone)
            ->assertJsonPath('user.position', 'Sales Lapangan');

        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'role_id' => $originalRoleId,
            'is_active' => true,
        ]);

        $user->refresh();
        $this->actingAs($user, 'sanctum')
            ->putJson('/api/auth/profile', [
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'position' => $user->position,
            ])
            ->assertOk();
    }

    public function test_profile_update_rejects_duplicate_email_and_phone(): void
    {
        $user = User::where('email', 'member.motif27@gmail.com')->firstOrFail();
        $otherUser = User::where('id', '!=', $user->getKey())->firstOrFail();
        $otherUserWithPhone = User::where('id', '!=', $user->getKey())
            ->whereNotNull('phone')
            ->firstOrFail();

        $this->actingAs($user, 'sanctum')
            ->putJson('/api/auth/profile', [
                'name' => $user->name,
                'email' => $otherUser->email,
                'phone' => $user->phone,
                'position' => $user->position,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);

        $this->putJson('/api/auth/profile', [
            'name' => $user->name,
            'email' => 'member.unique@example.test',
            'phone' => $otherUserWithPhone->phone,
            'position' => $user->position,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['phone']);
    }

    public function test_profile_update_requires_authentication(): void
    {
        $this->putJson('/api/auth/profile', [
            'name' => 'Unauthorized',
            'email' => 'unauthorized@example.test',
        ])->assertUnauthorized();
    }
}
