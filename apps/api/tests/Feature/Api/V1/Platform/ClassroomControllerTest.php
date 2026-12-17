<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentEnrollment;

class ClassroomControllerTest extends PlatformApiTestCase
{
    public function test_cree_une_classe_associee_a_une_structure_active(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $cycle = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'cycle',
            'label' => 'Cycle primaire',
        ]);
        $node = AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
            'label' => 'Première',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/classes", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $node->id,
            'name' => '  Première A  ',
            'capacity' => 45,
        ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Première A')
            ->assertJsonPath('data.capacity', 45)
            ->assertJsonPath('data.structure_label', 'Cycle primaire > Première');

        $this->assertDatabaseHas('classrooms', [
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $node->id,
            'name' => 'Première A',
            'capacity' => 45,
        ]);
    }

    public function test_refuse_un_nom_de_classe_duplique_sans_distinguer_la_casse_avec_422(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $node = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'niveau',
        ]);
        Classroom::factory()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $node->id,
            'name' => 'Première A',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/classes", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $node->id,
            'name' => 'première a',
            'capacity' => 45,
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.name.0', 'Une classe portant ce nom existe déjà pour cet élément pédagogique.');

        $this->assertDatabaseCount('classrooms', 1);
    }

    public function test_retourne_l_effectif_actif_et_courant_de_chaque_classe(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $classroom = Classroom::factory()->for($schoolYear)->create([
            'establishment_id' => $establishment->id,
        ]);
        $actif = Student::factory()->for($establishment)->create(['status' => 'actif']);
        $inactif = Student::factory()->for($establishment)->create(['status' => 'suspendu']);
        StudentEnrollment::factory()->create([
            'establishment_id' => $establishment->id,
            'student_id' => $actif->id,
            'school_year_id' => $schoolYear->id,
            'classroom_id' => $classroom->id,
            'is_current' => true,
        ]);
        StudentEnrollment::factory()->create([
            'establishment_id' => $establishment->id,
            'student_id' => $inactif->id,
            'school_year_id' => $schoolYear->id,
            'classroom_id' => $classroom->id,
            'is_current' => true,
        ]);
        $this->connecterGestionnaireEtablissementAvec('students.view', $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/classes")
            ->assertOk()
            ->assertJsonPath('data.0.student_count', 1);
    }

    public function test_refuse_un_element_inactif_avec_422(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $node = AcademicStructureNode::factory()->for($schoolYear)->create([
            'is_active' => false,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/classes", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $node->id,
            'name' => 'Première A',
            'capacity' => 45,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['academic_structure_node_id']);

        $this->assertDatabaseCount('classrooms', 0);
    }

    public function test_refuse_de_rattacher_une_classe_a_un_cycle_parent_avec_422(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $cycle = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'cycle',
            'label' => 'Humanités générales',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/classes", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $cycle->id,
            'name' => 'Classe erronée',
            'capacity' => 45,
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.academic_structure_node_id.0', 'Choisissez un niveau de classe actif sans sous-élément, rattaché à des éléments parents actifs.');

        $this->assertDatabaseCount('classrooms', 0);
    }

    public function test_refuse_de_rattacher_une_classe_a_un_niveau_qui_contient_des_sous_elements(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $level = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'niveau',
            'label' => '1re année',
        ]);
        AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $level->id,
            'kind' => 'option',
            'label' => 'Option imbriquée',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/classes", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $level->id,
            'name' => 'Classe erronée',
            'capacity' => 45,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['academic_structure_node_id']);

        $this->assertDatabaseCount('classrooms', 0);
    }

    public function test_refuse_de_rattacher_une_classe_si_un_parent_est_desactive(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $cycle = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'cycle',
            'is_active' => false,
        ]);
        $level = AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/classes", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $level->id,
            'name' => 'Classe avec parent inactif',
            'capacity' => 45,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['academic_structure_node_id']);

        $this->assertDatabaseCount('classrooms', 0);
    }
}
