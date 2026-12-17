<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\Establishment;
use App\Models\Organization;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Support\Facades\Hash;

class PlatformUserControllerTest extends PlatformApiTestCase
{
    public function test_un_administrateur_botangi_ne_recoit_pas_les_ecoles_et_ne_peut_pas_agir_dans_leur_espace(): void
    {
        $administrateur = $this->connecterAdministrateurAvec('platform.users.manage');
        $establishment = Establishment::factory()->create();
        $rolePlateforme = $administrateur->platformRoles()->firstOrFail();
        $permissionsEtablissement = collect(['students.view', 'settings.manage'])->map(
            fn (string $code): Permission => Permission::factory()->create(['code' => $code]),
        );
        $rolePlateforme->permissions()->attach($permissionsEtablissement->pluck('id')->all());

        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.memberships.0.scope', 'platform')
            ->assertJsonPath('data.roles.0.permissions', ['platform.users.manage'])
            ->assertJsonCount(0, 'data.organizations')
            ->assertJsonCount(0, 'data.schools');

        $this->getJson("/api/v1/establishments/{$establishment->id}/students")
            ->assertForbidden();

        $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertForbidden();

        $this->assertDatabaseCount('school_years', 0);
    }

    public function test_l_administration_plateforme_ne_liste_que_ses_roles_et_comptes(): void
    {
        $this->connecterAdministrateurAvec('platform.users.manage');
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $organization = Organization::factory()->create();
        $establishment = $organization->establishments()->create(['name' => 'École Kiese']);
        $agent = User::factory()->create(['email' => 'agent.ecole@example.cd']);
        $roleAgent = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        $agent->establishmentRoles()->attach($roleAgent, [
            'establishment_id' => $establishment->id,
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);

        $this->getJson('/api/v1/platform/roles')
            ->assertOk()
            ->assertJsonPath('data.0.permissions', ['platform.users.manage'])
            ->assertJsonMissing(['code' => 'establishment.secretary']);

        $this->getJson('/api/v1/platform/users')
            ->assertOk()
            ->assertJsonMissing(['email' => 'agent.ecole@example.cd']);
    }

    public function test_le_seeder_n_attribue_pas_de_permissions_scolaires_au_role_plateforme(): void
    {
        $rolePlateforme = Role::factory()->create([
            'code' => 'platform.super_admin',
            'scope' => Role::SCOPE_PLATFORM,
        ]);

        $this->seed(PermissionSeeder::class);

        $this->assertDatabaseMissing('permission_role', [
            'role_id' => $rolePlateforme->id,
            'permission_id' => Permission::query()->where('code', 'students.manage')->value('id'),
        ]);
        $this->assertDatabaseHas('permission_role', [
            'role_id' => $rolePlateforme->id,
            'permission_id' => Permission::query()->where('code', 'platform.plans.manage')->value('id'),
        ]);
    }

    public function test_un_administrateur_botangi_ne_peut_pas_creer_ni_affecter_un_agent_scolaire(): void
    {
        $this->connecterAdministrateurAvec('platform.users.manage');
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $establishment = Establishment::factory()->create();
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        $motDePasseInitial = 'MotDePasseAvant-2026';
        $user = User::factory()->create([
            'name' => 'Compte déjà existant',
            'email' => 'existant@example.cd',
            'password' => $motDePasseInitial,
        ]);

        $payload = [
            'name' => $user->name,
            'email' => $user->email,
            'password' => null,
            'password_confirmation' => null,
            'role_id' => $role->id,
            'scope' => 'establishment',
            'scope_id' => $establishment->id,
        ];

        $this->postJson('/api/v1/platform/users', $payload)->assertForbidden();
        $this->assertTrue(Hash::check($motDePasseInitial, $user->fresh()->password));
        $this->assertDatabaseMissing('user_establishment_roles', [
            'user_id' => $user->id,
            'establishment_id' => $establishment->id,
            'role_id' => $role->id,
        ]);
        $this->assertDatabaseMissing('users', ['email' => 'nouvel.agent@example.cd']);

        $payload['email'] = 'nouvel.agent@example.cd';
        $this->postJson('/api/v1/platform/users', $payload)->assertForbidden();
        $this->assertDatabaseMissing('users', ['email' => 'nouvel.agent@example.cd']);
    }

    public function test_un_gestionnaire_d_organisation_garde_l_acces_aux_ecoles_de_son_organisation(): void
    {
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $establishment = Establishment::factory()->create();
        $role = Role::query()->where('code', 'organization.manager')->firstOrFail();
        $gestionnaire = User::factory()->create(['is_active' => true]);
        $gestionnaire->organizationRoles()->attach($role, [
            'organization_id' => $establishment->organization_id,
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($gestionnaire, 'sanctum');

        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonCount(1, 'data.organizations')
            ->assertJsonCount(1, 'data.schools');

        $this->getJson("/api/v1/establishments/{$establishment->id}/classes")
            ->assertOk();
    }
}
