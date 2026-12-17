<?php

namespace Tests\Feature\Api\V1;

use App\Models\Establishment;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class EstablishmentUserControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
    }

    public function test_le_directeur_liste_et_invite_les_agents_de_son_etablissement(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterDirecteur($establishment);
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        Notification::fake();

        $this->getJson("/api/v1/establishments/{$establishment->id}/users")
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->postJson("/api/v1/establishments/{$establishment->id}/users/invitations", [
            'name' => 'Jean Bobele',
            'email' => 'jean.bobele@example.cd',
            'role_id' => $role->id,
        ])
            ->assertCreated()
            ->assertJsonPath('data.memberships.0.scope', 'school')
            ->assertJsonPath('data.memberships.0.scope_id', (string) $establishment->id)
            ->assertJsonPath('invitation_sent', true);

        $invited = User::query()->where('email', 'jean.bobele@example.cd')->firstOrFail();
        $this->assertDatabaseHas('user_establishment_roles', [
            'user_id' => $invited->id,
            'establishment_id' => $establishment->id,
            'role_id' => $role->id,
        ]);
        Notification::assertSentTo($invited, ResetPassword::class);
    }

    public function test_un_administrateur_botangi_ne_peut_pas_inviter_dans_un_etablissement(): void
    {
        $establishment = Establishment::factory()->create();
        $administrator = User::factory()->create(['is_active' => true]);
        $role = Role::factory()->create(['scope' => Role::SCOPE_PLATFORM]);
        $role->permissions()->attach(Permission::query()->where('code', 'settings.manage')->firstOrFail());
        $administrator->platformRoles()->attach($role, [
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($administrator, 'sanctum');
        $secretary = Role::query()->where('code', 'establishment.secretary')->firstOrFail();

        $this->postJson("/api/v1/establishments/{$establishment->id}/users/invitations", [
            'name' => 'Agent scolaire',
            'email' => 'agent.scolaire@example.cd',
            'role_id' => $secretary->id,
        ])->assertForbidden();

        $this->assertDatabaseMissing('users', ['email' => 'agent.scolaire@example.cd']);
    }

    private function connecterDirecteur(Establishment $establishment): User
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('code', 'establishment.director')->firstOrFail();
        $user->establishmentRoles()->attach($role, [
            'establishment_id' => $establishment->getKey(),
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($user, 'sanctum');

        return $user;
    }
}
