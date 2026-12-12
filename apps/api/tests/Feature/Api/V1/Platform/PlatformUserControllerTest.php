<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\Establishment;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Support\Facades\Hash;

class PlatformUserControllerTest extends PlatformApiTestCase
{
    public function test_cree_un_compte_et_attribue_le_role_de_secretaire(): void
    {
        $this->connecterAdministrateurAvec('platform.users.manage');
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $establishment = Establishment::factory()->create();
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();

        $response = $this->postJson('/api/v1/platform/users', [
            'name' => 'Secrétaire Botangi',
            'email' => 'secretaire@example.cd',
            'password' => 'MotDePasseTest-2026',
            'password_confirmation' => 'MotDePasseTest-2026',
            'role_id' => $role->id,
            'scope' => 'establishment',
            'scope_id' => $establishment->id,
        ]);

        $response
            ->assertCreated()
            ->assertJsonPath('data.email', 'secretaire@example.cd')
            ->assertJsonPath('data.memberships.0.scope', 'school')
            ->assertJsonPath('data.memberships.0.scope_id', (string) $establishment->id)
            ->assertJsonPath('data.role_label', 'Secrétaire');

        $user = User::query()->where('email', 'secretaire@example.cd')->firstOrFail();
        $this->assertTrue(Hash::check('MotDePasseTest-2026', $user->password));
        $this->assertDatabaseHas('user_establishment_roles', [
            'user_id' => $user->id,
            'establishment_id' => $establishment->id,
            'role_id' => $role->id,
            'revoked_at' => null,
        ]);

        $this->getJson('/api/v1/platform/roles')
            ->assertOk()
            ->assertJsonFragment(['code' => 'establishment.secretary', 'label' => 'Secrétaire']);
        $this->getJson('/api/v1/platform/users')
            ->assertOk()
            ->assertJsonFragment(['email' => 'secretaire@example.cd', 'role_label' => 'Secrétaire']);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.schools.0.id', (string) $establishment->id)
            ->assertJsonPath('data.organizations.0.id', (string) $establishment->organization_id);

        $this->getJson("/api/v1/establishments/{$establishment->id}/students")
            ->assertOk();

        $this->getJson('/api/v1/platform/organizations')->assertForbidden();
    }

    public function test_attribue_un_role_a_un_compte_existant_sans_changer_son_mot_de_passe(): void
    {
        $this->connecterAdministrateurAvec('platform.users.manage');
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $establishment = Establishment::factory()->create();
        $role = Role::query()->where('code', 'establishment.viewer')->firstOrFail();
        $user = User::factory()->create([
            'name' => 'Compte déjà existant',
            'email' => 'existant@example.cd',
            'password' => 'MotDePasseAvant-2026',
        ]);

        $this->postJson('/api/v1/platform/users', [
            'name' => $user->name,
            'email' => $user->email,
            'password' => null,
            'password_confirmation' => null,
            'role_id' => $role->id,
            'scope' => 'establishment',
            'scope_id' => $establishment->id,
        ])
            ->assertOk()
            ->assertJsonPath('message', 'Rôle attribué au compte existant.');

        $this->assertTrue(Hash::check('MotDePasseAvant-2026', $user->fresh()->password));
        $this->assertDatabaseHas('user_establishment_roles', [
            'user_id' => $user->id,
            'establishment_id' => $establishment->id,
            'role_id' => $role->id,
        ]);
    }

    public function test_refuse_un_role_d_un_autre_contexte(): void
    {
        $this->connecterAdministrateurAvec('platform.users.manage');
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $establishment = Establishment::factory()->create();
        $role = Role::query()->where('code', 'organization.manager')->firstOrFail();

        $this->postJson('/api/v1/platform/users', [
            'name' => 'Secrétaire Botangi',
            'email' => 'role-invalide@example.cd',
            'password' => 'MotDePasseTest-2026',
            'password_confirmation' => 'MotDePasseTest-2026',
            'role_id' => $role->id,
            'scope' => 'establishment',
            'scope_id' => $establishment->id,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role_id']);

        $this->assertDatabaseMissing('users', ['email' => 'role-invalide@example.cd']);
    }

    public function test_refuse_le_meme_role_deux_fois_dans_le_meme_etablissement(): void
    {
        $this->connecterAdministrateurAvec('platform.users.manage');
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $establishment = Establishment::factory()->create();
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        $payload = [
            'name' => 'Secrétaire Botangi',
            'email' => 'secretaire@example.cd',
            'password' => 'MotDePasseTest-2026',
            'password_confirmation' => 'MotDePasseTest-2026',
            'role_id' => $role->id,
            'scope' => 'establishment',
            'scope_id' => $establishment->id,
        ];

        $this->postJson('/api/v1/platform/users', $payload)->assertCreated();
        $payload['password'] = null;
        $payload['password_confirmation'] = null;
        $this->postJson('/api/v1/platform/users', $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role_id']);

        $this->assertDatabaseCount('user_establishment_roles', 1);
    }
}
