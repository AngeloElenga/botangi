<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\EstablishmentProfileOption;
use App\Models\Organization;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class EstablishmentProfileOptionControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_cree_une_option_personnalisee_en_nettoyant_les_espaces(): void
    {
        $organization = Organization::factory()->create();
        $this->connecterAdministrateurPlateforme();

        $response = $this->postJson('/api/v1/platform/establishment-profile-options', [
            'organization_id' => $organization->id,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => '  Lycée technique  ',
        ]);

        $response
            ->assertCreated()
            ->assertJsonPath('data.organization_id', (string) $organization->id)
            ->assertJsonPath('data.field', EstablishmentProfileOption::SCHOOL_TYPE)
            ->assertJsonPath('data.label', 'Lycée technique')
            ->assertJsonPath('data.is_active', true);

        $this->assertDatabaseHas('establishment_profile_options', [
            'organization_id' => $organization->id,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => 'Lycée technique',
            'is_active' => true,
        ]);
    }

    public function test_refuse_un_doublon_global_dans_une_organisation_avec_422(): void
    {
        $organization = Organization::factory()->create();
        EstablishmentProfileOption::factory()->create([
            'organization_id' => null,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => 'Complexe scolaire',
        ]);
        $this->connecterAdministrateurPlateforme();

        $this->postJson('/api/v1/platform/establishment-profile-options', [
            'organization_id' => $organization->id,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => 'Complexe scolaire',
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.label.0', 'Cette option existe déjà dans le périmètre choisi.');

        $this->assertDatabaseCount('establishment_profile_options', 1);
    }

    public function test_autorise_le_meme_libelle_dans_deux_organisations_differentes(): void
    {
        $firstOrganization = Organization::factory()->create();
        $secondOrganization = Organization::factory()->create();
        EstablishmentProfileOption::factory()->create([
            'organization_id' => $firstOrganization->id,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => 'École technique',
        ]);
        $this->connecterAdministrateurPlateforme();

        $response = $this->postJson('/api/v1/platform/establishment-profile-options', [
            'organization_id' => $secondOrganization->id,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => 'École technique',
        ]);

        $response->assertCreated();
        $this->assertDatabaseHas('establishment_profile_options', [
            'organization_id' => $secondOrganization->id,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => 'École technique',
        ]);
    }

    public function test_desactive_une_option_sans_la_supprimer(): void
    {
        $option = EstablishmentProfileOption::factory()->create();
        $this->connecterAdministrateurPlateforme();

        $response = $this->patchJson(
            "/api/v1/platform/establishment-profile-options/{$option->id}",
            ['is_active' => false],
        );

        $response
            ->assertOk()
            ->assertJsonPath('data.id', (string) $option->id)
            ->assertJsonPath('data.is_active', false);

        $this->assertDatabaseHas('establishment_profile_options', [
            'id' => $option->id,
            'is_active' => false,
        ]);
        $this->assertDatabaseCount('establishment_profile_options', 1);
    }

    public function test_refuse_un_champ_de_profil_inconnu_avec_422(): void
    {
        $this->connecterAdministrateurPlateforme();

        $this->postJson('/api/v1/platform/establishment-profile-options', [
            'field' => 'filiere',
            'label' => 'Sciences infirmières',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['field']);

        $this->assertDatabaseCount('establishment_profile_options', 0);
    }

    public function test_refuse_une_modification_non_authentifiee_avec_401(): void
    {
        $option = EstablishmentProfileOption::factory()->create();

        $this->patchJson(
            "/api/v1/platform/establishment-profile-options/{$option->id}",
            ['is_active' => false],
        )->assertUnauthorized();

        $this->assertDatabaseHas('establishment_profile_options', [
            'id' => $option->id,
            'is_active' => true,
        ]);
    }

    private function connecterAdministrateurPlateforme(): void
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::factory()->create(['scope' => Role::SCOPE_PLATFORM]);
        $permission = Permission::factory()->create([
            'code' => 'platform.organizations.manage',
        ]);

        $role->permissions()->attach($permission);
        $user->platformRoles()->attach($role, [
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($user, 'sanctum');
    }
}
