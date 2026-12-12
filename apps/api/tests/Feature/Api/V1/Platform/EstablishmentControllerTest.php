<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\Organization;

class EstablishmentControllerTest extends PlatformApiTestCase
{
    public function test_cree_un_etablissement_dans_l_organisation_choisie(): void
    {
        $organization = Organization::factory()->create();
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson('/api/v1/platform/establishments', [
            'organization_id' => $organization->id,
            'name' => 'École Alpha',
            'matricule_prefix' => 'EAL',
        ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'École Alpha')
            ->assertJsonPath('data.matricule_prefix', 'EAL');

        $this->assertDatabaseHas('establishments', [
            'organization_id' => $organization->id,
            'name' => 'École Alpha',
            'matricule_prefix' => 'EAL',
        ]);
    }

    public function test_refuse_un_etablissement_sans_organisation_existante_avec_422(): void
    {
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson('/api/v1/platform/establishments', [
            'organization_id' => 999999,
            'name' => 'École Alpha',
            'matricule_prefix' => 'EAL',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['organization_id']);

        $this->assertDatabaseCount('establishments', 0);
    }
}
