<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\Establishment;
use App\Models\EstablishmentProfile;
use App\Models\EstablishmentProfileOption;

class EstablishmentProfileControllerTest extends PlatformApiTestCase
{
    public function test_enregistre_le_reseau_d_un_etablissement_public_conventionne(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerOptionsDeProfil($establishment);
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson('/api/v1/platform/establishment-profiles', [
            'establishment_id' => $establishment->id,
            'school_type' => 'Institut technique médical',
            'administrative_status' => EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE,
            'management_network' => 'ECC',
        ])
            ->assertCreated()
            ->assertJsonPath('data.management_network', 'ECC');

        $this->assertDatabaseHas('establishment_profiles', [
            'establishment_id' => $establishment->id,
            'administrative_status' => EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE,
            'management_network' => 'ECC',
        ]);
    }

    public function test_exige_un_reseau_pour_un_etablissement_public_conventionne_avec_422(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerOptionsDeProfil($establishment);
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson('/api/v1/platform/establishment-profiles', [
            'establishment_id' => $establishment->id,
            'school_type' => 'Institut technique médical',
            'administrative_status' => EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['management_network']);

        $this->assertDatabaseCount('establishment_profiles', 0);
    }

    public function test_refuse_un_reseau_pour_un_statut_prive_avec_422(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerOptionsDeProfil($establishment, 'Privé');
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson('/api/v1/platform/establishment-profiles', [
            'establishment_id' => $establishment->id,
            'school_type' => 'Institut technique médical',
            'administrative_status' => 'Privé',
            'management_network' => 'ECC',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['management_network']);

        $this->assertDatabaseCount('establishment_profiles', 0);
    }

    private function creerOptionsDeProfil(Establishment $establishment, string $status = EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE): void
    {
        EstablishmentProfileOption::factory()->create([
            'organization_id' => $establishment->organization_id,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => 'Institut technique médical',
        ]);
        EstablishmentProfileOption::factory()->create([
            'organization_id' => $establishment->organization_id,
            'field' => EstablishmentProfileOption::ADMINISTRATIVE_STATUS,
            'label' => $status,
        ]);
    }
}
