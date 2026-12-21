<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\AcademicStructureNode;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\User;

class SchoolYearControllerTest extends PlatformApiTestCase
{
    public function test_cree_une_annee_courante_et_archive_la_precedente(): void
    {
        $establishment = Establishment::factory()->create();
        $previousYear = $establishment->schoolYears()->create([
            'label' => '2025-2026',
            'is_current' => true,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $response = $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => ' 2026-2027 ',
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
            'is_current' => true,
        ]);

        $response
            ->assertCreated()
            ->assertJsonPath('data.label', '2026-2027')
            ->assertJsonPath('data.is_current', true);

        $this->assertDatabaseHas('school_years', [
            'establishment_id' => $establishment->id,
            'label' => '2026-2027',
            'is_current' => true,
        ]);
        $this->assertDatabaseHas('school_years', [
            'id' => $previousYear->id,
            'is_current' => false,
        ]);
        $this->assertSame(8, SchoolYear::query()->whereKey($response->json('data.id'))->firstOrFail()->academicPeriods()->count());
    }

    public function test_change_de_regime_archive_l_ancien_calendrier_et_genere_le_nouveau(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $created = $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertCreated();
        $schoolYear = SchoolYear::findOrFail($created->json('data.id'));

        $this->patchJson("/api/v1/establishments/{$establishment->id}/school-years/{$schoolYear->id}", [
            'academic_regime' => 'trimestriel',
        ])->assertOk()->assertJsonPath('data.academic_regime', 'trimestriel');

        $this->assertSame(3, $schoolYear->academicPeriods()->where('is_active', true)->count());
        $this->assertSame(8, $schoolYear->academicPeriods()->where('is_active', false)->count());
    }

    public function test_genere_les_six_niveaux_primaires_a_la_creation_de_l_annee(): void
    {
        $establishment = Establishment::factory()->create();
        $establishment->schoolProfiles()->create(['school_type' => 'Primaire']);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $response = $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertCreated();

        $schoolYearId = $response->json('data.id');

        $this->assertDatabaseCount('academic_structure_nodes', 7);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYearId,
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
            'parent_id' => null,
        ]);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYearId,
            'kind' => 'niveau',
            'label' => '6e année',
        ]);
        $this->assertSame(6, SchoolYear::findOrFail($schoolYearId)->classrooms()->count());
    }

    public function test_genere_un_complexe_scolaire_de_la_maternelle_jusqu_aux_humanites(): void
    {
        $establishment = Establishment::factory()->create();
        $establishment->schoolProfiles()->create(['school_type' => 'Complexe scolaire']);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $response = $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertCreated();

        $schoolYear = SchoolYear::findOrFail($response->json('data.id'));

        $this->assertSame(27, $schoolYear->structureNodes()->count());
        $this->assertSame(19, $schoolYear->classrooms()->count());
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'kind' => 'cycle',
            'label' => 'Enseignement maternel',
            'position' => 0,
        ]);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
            'position' => 1,
        ]);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'kind' => 'cycle',
            'label' => 'Cycle terminal de l’éducation de base (CTEB)',
            'position' => 2,
        ]);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'kind' => 'niveau',
            'label' => '3e année',
        ]);
    }

    public function test_genere_le_cteb_et_les_humanites_generales_pour_un_profil_secondaire_general(): void
    {
        $establishment = Establishment::factory()->create();
        $establishment->schoolProfiles()->create(['school_type' => 'Secondaire général']);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $response = $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertCreated();

        $schoolYearId = $response->json('data.id');

        $this->assertSame(16, SchoolYear::findOrFail($schoolYearId)->structureNodes()->count());
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYearId,
            'label' => '7e année',
        ]);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYearId,
            'label' => 'Biologie-Chimie',
            'kind' => 'option',
        ]);
        $option = AcademicStructureNode::query()
            ->where('school_year_id', $schoolYearId)
            ->where('label', 'Biologie-Chimie')
            ->firstOrFail();
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYearId,
            'parent_id' => $option->id,
            'kind' => 'niveau',
            'label' => '4e année',
        ]);
    }

    public function test_propose_un_socle_itm_sans_imposer_une_filiere(): void
    {
        $establishment = Establishment::factory()->create();
        $establishment->schoolProfiles()->create(['school_type' => 'Institut technique médical (ITM)']);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $response = $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertCreated();

        $schoolYearId = $response->json('data.id');

        $this->assertSame(2, SchoolYear::findOrFail($schoolYearId)->structureNodes()->count());
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYearId,
            'kind' => 'cycle',
            'label' => 'Humanités techniques (ITM)',
            'parent_id' => null,
        ]);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYearId,
            'kind' => 'section',
            'label' => 'Sciences de santé',
        ]);
        $this->assertDatabaseMissing('academic_structure_nodes', [
            'school_year_id' => $schoolYearId,
            'kind' => 'filiere',
        ]);
    }

    public function test_ne_devine_pas_les_niveaux_d_un_profil_technique_generique(): void
    {
        $establishment = Establishment::factory()->create();
        $establishment->schoolProfiles()->create([
            'school_type' => 'Secondaire technique et professionnel (ITM, ITI, ITP...)',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertCreated();

        $this->assertDatabaseCount('academic_structure_nodes', 0);
    }

    public function test_ne_genere_pas_de_niveaux_pour_un_type_personnalise_inconnu(): void
    {
        $establishment = Establishment::factory()->create();
        $establishment->schoolProfiles()->create(['school_type' => 'Parcours expérimental propre à l’école']);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertCreated();

        $this->assertDatabaseCount('academic_structure_nodes', 0);
    }

    public function test_refuse_une_periode_inversee_avec_422_sans_modifier_la_base(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $response = $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
            'start_date' => '2027-06-30',
            'end_date' => '2026-09-01',
            'is_current' => true,
        ]);

        $response
            ->assertUnprocessable()
            ->assertJsonPath('errors.end_date.0', 'La date de fin doit être égale ou postérieure à la date de début.');

        $this->assertDatabaseMissing('school_years', [
            'establishment_id' => $establishment->id,
            'label' => '2026-2027',
        ]);
    }

    public function test_refuse_la_modification_d_une_annee_d_un_autre_etablissement_avec_404(): void
    {
        $routeEstablishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $otherYear = SchoolYear::factory()->for($otherEstablishment)->create([
            'label' => '2026-2027',
            'is_current' => false,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $routeEstablishment);

        $this->patchJson(
            "/api/v1/establishments/{$routeEstablishment->id}/school-years/{$otherYear->id}",
            ['is_current' => true],
        )->assertNotFound();

        $this->assertDatabaseHas('school_years', [
            'id' => $otherYear->id,
            'is_current' => false,
        ]);
    }

    public function test_refuse_un_visiteur_non_authentifie_avec_401(): void
    {
        $establishment = Establishment::factory()->create();

        $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertUnauthorized();

        $this->assertDatabaseMissing('school_years', [
            'establishment_id' => $establishment->id,
            'label' => '2026-2027',
        ]);
    }

    public function test_refuse_une_action_sans_permission_avec_403(): void
    {
        $establishment = Establishment::factory()->create();
        $this->actingAs(User::factory()->create(['is_active' => true]), 'sanctum');

        $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertForbidden();

        $this->assertDatabaseMissing('school_years', [
            'establishment_id' => $establishment->id,
            'label' => '2026-2027',
        ]);
    }
}
