<?php

namespace Tests\Feature;

use App\Models\AcademicStructureNode;
use App\Models\Establishment;
use App\Models\SchoolYear;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentAcademicCourseControllerTest extends PlatformApiTestCase
{
    public function test_cree_un_cours_pour_un_niveau_de_l_annee_selectionnee(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $level = $this->creerNiveau($schoolYear);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-courses", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $level->id,
            'label' => 'Biologie',
            'activity_type' => 'Laboratoire et théorie',
        ])
            ->assertCreated()
            ->assertJsonPath('data.code', 'BIO-001')
            ->assertJsonPath('data.label', 'Biologie')
            ->assertJsonPath('data.activity_type', 'Laboratoire et théorie')
            ->assertJsonPath('data.school_year_id', (string) $schoolYear->id)
            ->assertJsonPath('data.structure_label', 'Humanités > Sciences > 1re année');

        $this->assertDatabaseHas('academic_courses', [
            'academic_structure_node_id' => $level->id,
            'code' => 'BIO-001',
            'label' => 'Biologie',
        ]);
    }

    public function test_n_affiche_que_les_cours_de_l_annee_demandee(): void
    {
        $establishment = Establishment::factory()->create();
        $firstYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $secondYear = SchoolYear::factory()->for($establishment)->create(['label' => '2027-2028']);
        $firstLevel = $this->creerNiveau($firstYear);
        $secondLevel = $this->creerNiveau($secondYear);
        $firstCourse = $firstLevel->academicCourses()->create(['code' => 'FR01', 'label' => 'Français']);
        $secondLevel->academicCourses()->create(['code' => 'FR01', 'label' => 'Français']);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/academic-courses?school_year_id={$firstYear->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', (string) $firstCourse->id);
    }

    public function test_un_enseignant_peut_charger_les_cours_pour_creer_une_evaluation(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $level = $this->creerNiveau($schoolYear);
        $course = $level->academicCourses()->create(['code' => 'FRA-001', 'label' => 'Français']);
        $this->connecterGestionnaireEtablissementAvec('pedagogy.view', $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/academic-courses/for-teaching")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', (string) $course->id);
    }

    public function test_refuse_un_cours_rattache_a_un_niveau_d_une_autre_annee(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $foreignYear = SchoolYear::factory()->for($otherEstablishment)->create();
        $foreignLevel = $this->creerNiveau($foreignYear);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-courses", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $foreignLevel->id,
            'label' => 'Mathématiques',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['academic_structure_node_id']);

        $this->assertDatabaseCount('academic_courses', 0);
    }

    public function test_refuse_de_rattacher_un_cours_a_un_cycle_parent(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $cycle = $schoolYear->structureNodes()->create([
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
            'position' => 0,
            'is_active' => true,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-courses", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $cycle->id,
            'label' => 'Français',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['academic_structure_node_id']);

        $this->assertDatabaseCount('academic_courses', 0);
    }

    public function test_refuse_de_lire_ou_modifier_les_cours_d_un_autre_etablissement(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $otherYear = SchoolYear::factory()->for($otherEstablishment)->create();
        $otherLevel = $this->creerNiveau($otherYear);
        $otherCourse = $otherLevel->academicCourses()->create(['code' => 'FR01', 'label' => 'Français']);
        $this->connecterGestionnaireEtablissementAvecPermissions(['settings.manage', 'pedagogy.view'], $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/academic-courses?school_year_id={$otherYear->id}")
            ->assertNotFound();
        $this->patchJson("/api/v1/establishments/{$establishment->id}/academic-courses/{$otherCourse->id}", [
            'is_active' => false,
        ])->assertNotFound();

        $this->assertDatabaseHas('academic_courses', [
            'id' => $otherCourse->id,
            'is_active' => true,
        ]);
    }

    public function test_genere_un_code_unique_pour_chaque_cours_du_niveau(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $level = $this->creerNiveau($schoolYear);
        $level->academicCourses()->create(['code' => 'MATH01', 'label' => 'Mathématiques']);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-courses", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $level->id,
            'code' => 'math01',
            'label' => 'Autre cours',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code']);

        $this->assertDatabaseCount('academic_courses', 1);
    }

    public function test_refuse_un_code_fourni_par_le_client(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $level = $this->creerNiveau($schoolYear);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-courses", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $level->id,
            'code' => 'IMPOSE',
            'label' => 'Sciences',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code']);

        $this->assertDatabaseCount('academic_courses', 0);
    }

    public function test_le_code_botangi_genere_ne_peut_pas_etre_remplace_par_le_client(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $level = $this->creerNiveau($schoolYear);
        $course = $level->academicCourses()->create(['code' => 'MAT-001', 'label' => 'Mathématiques']);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->patchJson("/api/v1/establishments/{$establishment->id}/academic-courses/{$course->id}", [
            'code' => 'FAUX-999',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code']);

        $this->assertDatabaseHas('academic_courses', [
            'id' => $course->id,
            'code' => 'MAT-001',
        ]);
    }

    public function test_desactive_un_cours_sans_supprimer_son_historique(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $level = $this->creerNiveau($schoolYear);
        $course = $level->academicCourses()->create(['code' => 'SCI01', 'label' => 'Sciences']);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->patchJson("/api/v1/establishments/{$establishment->id}/academic-courses/{$course->id}", [
            'is_active' => false,
        ])->assertOk()->assertJsonPath('data.is_active', false);

        $this->assertDatabaseHas('academic_courses', [
            'id' => $course->id,
            'is_active' => false,
        ]);
    }

    public function test_refuse_l_acces_sans_permission_de_configuration(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $level = $this->creerNiveau($schoolYear);
        $this->connecterGestionnaireEtablissementAvec('students.view', $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/academic-courses")->assertForbidden();
        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-courses", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $level->id,
            'label' => 'Sciences',
        ])->assertForbidden();
    }

    private function creerNiveau(SchoolYear $schoolYear): AcademicStructureNode
    {
        $cycle = $schoolYear->structureNodes()->create([
            'kind' => 'cycle',
            'label' => 'Humanités',
            'position' => 0,
            'is_active' => true,
        ]);
        $section = $schoolYear->structureNodes()->create([
            'parent_id' => $cycle->id,
            'kind' => 'section',
            'label' => 'Sciences',
            'position' => 0,
            'is_active' => true,
        ]);

        return $schoolYear->structureNodes()->create([
            'parent_id' => $section->id,
            'kind' => 'niveau',
            'label' => '1re année',
            'position' => 0,
            'is_active' => true,
        ]);
    }
}
