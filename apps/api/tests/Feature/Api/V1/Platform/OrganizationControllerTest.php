<?php

namespace Tests\Feature\Api\V1\Platform;

class OrganizationControllerTest extends PlatformApiTestCase
{
    public function test_cree_une_organisation_et_retourne_201(): void
    {
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson('/api/v1/platform/organizations', [
            'name' => 'Groupe scolaire Alpha',
        ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Groupe scolaire Alpha');

        $this->assertDatabaseHas('organizations', [
            'name' => 'Groupe scolaire Alpha',
        ]);
    }

    public function test_refuse_une_organisation_sans_nom_avec_422(): void
    {
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson('/api/v1/platform/organizations', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        $this->assertDatabaseCount('organizations', 0);
    }
}
