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

    public function test_genere_les_niveaux_du_profil_dans_une_annee_scolaire_vide(): void
    {
        $establishment = Establishment::factory()->create();
        $currentYear = $establishment->schoolYears()->create(['label' => '2026-2027', 'is_current' => true]);
        $plannedYear = $establishment->schoolYears()->create(['label' => '2027-2028', 'is_current' => false]);
        $this->creerOptionsDeProfil($establishment, 'Privé', 'Primaire');
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson('/api/v1/platform/establishment-profiles', [
            'establishment_id' => $establishment->id,
            'school_type' => 'Primaire',
            'administrative_status' => 'Privé',
        ])->assertCreated();

        $this->assertDatabaseCount('academic_structure_nodes', 7);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $currentYear->id,
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
        ]);
        $this->assertDatabaseMissing('academic_structure_nodes', [
            'school_year_id' => $plannedYear->id,
        ]);
    }

    public function test_un_changement_de_profil_ne_remplace_pas_une_structure_deja_generee(): void
    {
        $establishment = Establishment::factory()->create();
        $establishment->schoolYears()->create(['label' => '2026-2027', 'is_current' => true]);
        $this->creerOptionsDeProfil($establishment, 'Privé', 'Primaire');
        EstablishmentProfileOption::factory()->create([
            'organization_id' => $establishment->organization_id,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => 'Institut technique médical (ITM)',
        ]);
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson('/api/v1/platform/establishment-profiles', [
            'establishment_id' => $establishment->id,
            'school_type' => 'Primaire',
            'administrative_status' => 'Privé',
        ])->assertCreated();

        $this->postJson('/api/v1/platform/establishment-profiles', [
            'establishment_id' => $establishment->id,
            'school_type' => 'Institut technique médical (ITM)',
            'administrative_status' => 'Privé',
        ])->assertOk();

        $this->assertDatabaseCount('academic_structure_nodes', 7);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
        ]);
        $this->assertDatabaseMissing('academic_structure_nodes', [
            'label' => 'Humanités techniques — A2',
        ]);
    }

    private function creerOptionsDeProfil(
        Establishment $establishment,
        string $status = EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE,
        string $schoolType = 'Institut technique médical',
    ): void {
        EstablishmentProfileOption::factory()->create([
            'organization_id' => $establishment->organization_id,
            'field' => EstablishmentProfileOption::SCHOOL_TYPE,
            'label' => $schoolType,
        ]);
        EstablishmentProfileOption::factory()->create([
            'organization_id' => $establishment->organization_id,
            'field' => EstablishmentProfileOption::ADMINISTRATIVE_STATUS,
            'label' => $status,
        ]);
    }
}
