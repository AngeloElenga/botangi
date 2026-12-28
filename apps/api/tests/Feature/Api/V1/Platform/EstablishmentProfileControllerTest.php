<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\Establishment;
use App\Models\EstablishmentProfile;
use App\Models\EstablishmentProfileOption;
use App\Models\Organization;

class EstablishmentProfileControllerTest extends PlatformApiTestCase
{
    public function test_un_administrateur_botangi_ne_peut_pas_configurer_le_profil_d_une_ecole(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerOptionsDeProfil($establishment);
        $this->connecterAdministrateurAvec('platform.organizations.manage');

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
            'school_type' => 'Institut technique médical',
            'administrative_status' => EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE,
            'management_network' => 'ECC',
        ])->assertForbidden();

        $this->assertDatabaseCount('establishment_profiles', 0);
    }

    public function test_le_gestionnaire_ne_recoit_que_les_options_actives_de_son_ecole(): void
    {
        $organization = Organization::factory()->create();
        $establishment = $organization->establishments()->create(['name' => 'École Kiese']);
        EstablishmentProfileOption::factory()->create(['label' => 'Type global']);
        EstablishmentProfileOption::factory()->create([
            'organization_id' => $organization->id,
            'label' => 'Type local',
        ]);
        EstablishmentProfileOption::factory()->create([
            'organization_id' => Organization::factory()->create()->id,
            'label' => 'Type externe',
        ]);
        EstablishmentProfileOption::factory()->create([
            'organization_id' => $organization->id,
            'label' => 'Type désactivé',
            'is_active' => false,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/profile-options")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonFragment(['label' => 'Type global'])
            ->assertJsonFragment(['label' => 'Type local'])
            ->assertJsonMissing(['label' => 'Type externe'])
            ->assertJsonMissing(['label' => 'Type désactivé']);
    }

    public function test_expose_le_catalogue_complet_des_modules_pedagogiques(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $response = $this->getJson("/api/v1/establishments/{$establishment->id}/academic-module-catalog")->assertOk();

        $this->assertCount(8, $response->json('data'));
        $modules = collect($response->json('data'))->keyBy('id');
        $expectedOptions = [
            'humanites_generales' => ['latin_philo', 'biologie_chimie', 'math_physique', 'pedagogie_generale', 'education_physique'],
            'humanites_techniques' => ['commerciale_gestion', 'mecanique_generale', 'mecanique_automobile', 'electricite', 'electronique', 'construction', 'sociale', 'coupe_couture', 'hotellerie_restauration'],
            'itm' => ['sciences_infirmieres', 'accoucheuse', 'technique_laboratoire', 'assistant_pharmacie', 'assainissement_hygiene'],
            'professionnel_a3' => ['aide_soignant_iem', 'informatique_bureautique', 'coupe_couture_a3', 'mecanique_auto_a3', 'menuiserie'],
            'superieur_lmd' => ['soins_infirmiers_lmd', 'sage_femme_lmd', 'gestion_lmd', 'informatique_lmd'],
        ];
        foreach ($expectedOptions as $moduleId => $optionIds) {
            $this->assertSame($optionIds, collect($modules[$moduleId]['options'])->pluck('id')->all());
        }
        $this->assertCount(3, $modules['maternelle']['levels']);
        $this->assertCount(6, $modules['primaire']['levels']);
        $this->assertSame(['7e année', '8e année'], $modules['cteb']['levels']);
        $this->assertCount(4, $modules['itm']['options'][0]['levels']);
        $this->assertSame(['L1', 'L2', 'L3', 'M1', 'M2'], $modules['superieur_lmd']['options'][0]['levels']);
        $response->assertJsonFragment(['label' => 'ITM / Sciences de Santé (A2)']);
        $response->assertJsonFragment(['label' => 'Supérieur / Universitaire (LMD)']);
        $response->assertJsonFragment(['label' => 'Aide-soignant (IEM)']);
    }

    public function test_enregistre_le_reseau_d_un_etablissement_public_conventionne(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerOptionsDeProfil($establishment);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
            'school_type' => 'Institut technique médical',
            'administrative_status' => EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE,
            'management_network' => 'ECC',
        ])
            ->assertCreated()
            ->assertJsonPath('data.management_network', 'ECC');

        $this->assertDatabaseHas('establishment_profiles', [
            'administrative_status' => EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE,
            'management_network' => 'ECC',
        ]);
    }

    public function test_exige_un_reseau_pour_un_etablissement_public_conventionne_avec_422(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerOptionsDeProfil($establishment);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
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
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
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
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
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
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
            'school_type' => 'Primaire',
            'administrative_status' => 'Privé',
        ])->assertCreated();

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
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

    public function test_complete_un_complexe_scolaire_deja_configure_sans_effacer_sa_structure(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = $establishment->schoolYears()->create(['label' => '2026-2027', 'is_current' => true]);
        $primaryCycle = $schoolYear->structureNodes()->create([
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
            'position' => 1,
            'is_active' => true,
        ]);
        foreach (['1re année', '2e année', '3e année', '4e année', '5e année', '6e année'] as $position => $label) {
            $schoolYear->structureNodes()->create([
                'parent_id' => $primaryCycle->id,
                'kind' => 'niveau',
                'label' => $label,
                'position' => $position,
                'is_active' => true,
            ]);
        }
        $this->creerOptionsDeProfil($establishment, 'Privé', 'Complexe scolaire');
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
            'school_type' => 'Complexe scolaire',
            'administrative_status' => 'Privé',
        ])->assertCreated();

        $this->assertSame(27, $schoolYear->structureNodes()->count());
        $this->assertSame(19, $schoolYear->classrooms()->count());
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'kind' => 'cycle',
            'label' => 'Enseignement maternel',
        ]);
        $this->assertDatabaseHas('classrooms', [
            'school_year_id' => $schoolYear->id,
            'name' => '1re année',
        ]);
    }

    public function test_enregistre_plusieurs_modules_et_genere_seulement_les_options_choisies(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = $establishment->schoolYears()->create(['label' => '2026-2027', 'is_current' => true]);
        $this->creerOptionsDeProfil($establishment, 'Privé', 'Ancien type');
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
            'administrative_status' => 'Privé',
            'academic_modules' => ['maternelle', 'primaire', 'cteb', 'humanites_generales', 'humanites_techniques', 'itm'],
            'academic_options' => [
                'humanites_generales' => ['biologie_chimie'],
                'humanites_techniques' => ['commerciale_gestion'],
                'itm' => ['sciences_infirmieres'],
            ],
        ])
            ->assertCreated()
            ->assertJsonPath('data.school_type', 'Complexe scolaire (Maternelle, Primaire, Secondaire CTEB, Humanités générales, Humanités techniques et professionnelles, ITM / Sciences de Santé (A2))');

        $profile = $establishment->schoolProfiles()->latest('id')->firstOrFail();
        $this->assertSame(['maternelle', 'primaire', 'cteb', 'humanites_generales', 'humanites_techniques', 'itm'], $profile->academic_modules);
        $this->assertSame(['biologie_chimie'], $profile->academic_options['humanites_generales']);
        $this->assertSame(35, $schoolYear->structureNodes()->count());
        $this->assertSame(23, $schoolYear->classrooms()->count());
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'kind' => 'option',
            'label' => 'Commerciale et Gestion',
        ]);
        $this->assertDatabaseMissing('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'label' => 'Latin-Philo',
        ]);
    }

    public function test_refuse_un_module_avec_options_sans_choix_de_filiere(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerOptionsDeProfil($establishment, 'Privé');
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
            'administrative_status' => 'Privé',
            'academic_modules' => ['itm'],
            'academic_options' => [],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['academic_options']);

        $this->assertDatabaseCount('establishment_profiles', 0);
    }

    public function test_ajoute_une_filiere_personnalisee_et_genere_ses_classes(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = $establishment->schoolYears()->create(['label' => '2026-2027', 'is_current' => true]);
        $this->creerOptionsDeProfil($establishment, 'Privé');
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/profile", [
            'administrative_status' => 'Privé',
            'academic_modules' => ['itm'],
            'academic_options' => [],
            'custom_academic_options' => ['itm' => ['Soins communautaires']],
        ])
            ->assertCreated()
            ->assertJsonPath('data.school_type', 'Secondaire technique et professionnel - ITM');

        $this->assertSame(7, $schoolYear->structureNodes()->count());
        $this->assertSame(4, $schoolYear->classrooms()->count());
        $firstClass = $schoolYear->classrooms()->orderBy('id')->firstOrFail();
        $this->assertSame('1re A2 Soins communautaires', $firstClass->full_name);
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
