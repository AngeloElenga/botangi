<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\StaffFunction;
use App\Models\StaffMember;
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

    public function test_cree_une_classe_sans_division_avec_nom_complet_et_capacite_par_defaut(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $cycle = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
        ]);
        $level = AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
            'label' => '1re année',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/classes", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $level->id,
        ])
            ->assertCreated()
            ->assertJsonPath('data.division', null)
            ->assertJsonPath('data.capacity', 45)
            ->assertJsonPath('data.full_name', '1re Primaire')
            ->assertJsonPath('data.group_label', 'Enseignement primaire');
    }

    public function test_genere_les_classes_manquantes_de_facon_idempotente(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $cycle = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
        ]);
        AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
            'label' => '1re année',
            'position' => 0,
        ]);
        AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
            'label' => '2e année',
            'position' => 1,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);
        $url = "/api/v1/establishments/{$establishment->id}/classes/generate";

        $this->postJson($url)->assertOk()->assertJsonPath('data.created_count', 2);
        $this->postJson($url)->assertOk()->assertJsonPath('data.created_count', 0);

        $this->assertDatabaseCount('classrooms', 2);
        $this->assertDatabaseHas('classrooms', ['school_year_id' => $schoolYear->id, 'capacity' => 45, 'division' => null]);
    }

    public function test_affiche_des_noms_complets_courts_pour_les_humanites_et_l_itm(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $technicalCycle = $schoolYear->structureNodes()->create([
            'kind' => 'cycle',
            'label' => 'Humanités techniques et professionnelles',
        ]);
        $technicalSection = $schoolYear->structureNodes()->create([
            'parent_id' => $technicalCycle->id,
            'kind' => 'section',
            'label' => 'Commerciale & Gestion',
        ]);
        $commercialOption = $schoolYear->structureNodes()->create([
            'parent_id' => $technicalSection->id,
            'kind' => 'option',
            'label' => 'Commerciale et Gestion',
        ]);
        $commercialLevel = $schoolYear->structureNodes()->create([
            'parent_id' => $commercialOption->id,
            'kind' => 'niveau',
            'label' => '1re année',
        ]);
        $itmCycle = $schoolYear->structureNodes()->create([
            'kind' => 'cycle',
            'label' => 'Humanités techniques (ITM)',
            'position' => 1,
        ]);
        $healthSection = $schoolYear->structureNodes()->create([
            'parent_id' => $itmCycle->id,
            'kind' => 'section',
            'label' => 'Sciences de Santé',
        ]);
        $nursingField = $schoolYear->structureNodes()->create([
            'parent_id' => $healthSection->id,
            'kind' => 'filiere',
            'label' => 'Sciences Infirmières',
        ]);
        $nursingLevel = $schoolYear->structureNodes()->create([
            'parent_id' => $nursingField->id,
            'kind' => 'niveau',
            'label' => '1re année',
        ]);
        $commercialClass = Classroom::factory()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $commercialLevel->id,
            'name' => '1re année',
        ]);
        $nursingClass = Classroom::factory()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $nursingLevel->id,
            'name' => '1re année',
        ]);

        $this->assertSame('1re H Commerciale', $commercialClass->full_name);
        $this->assertSame('1re A2 Infirmière', $nursingClass->full_name);
    }

    public function test_modifie_une_classe_et_signale_quand_l_effectif_depasse_la_nouvelle_capacite(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $cycle = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
        ]);
        $level = AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
            'label' => '1re année',
        ]);
        $classroom = Classroom::factory()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $level->id,
            'name' => '1re année',
        ]);
        $function = StaffFunction::factory()->for($establishment)->create();
        $teacher = StaffMember::factory()->for($function)->create(['establishment_id' => $establishment->id]);
        foreach (Student::factory()->count(2)->create(['establishment_id' => $establishment->id]) as $student) {
            StudentEnrollment::factory()->create([
                'establishment_id' => $establishment->id,
                'student_id' => $student->id,
                'school_year_id' => $schoolYear->id,
                'classroom_id' => $classroom->id,
                'is_current' => true,
            ]);
        }
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->patchJson("/api/v1/establishments/{$establishment->id}/classes/{$classroom->id}", [
            'capacity' => 1,
            'division' => 'A',
            'class_teacher_id' => $teacher->id,
        ])
            ->assertOk()
            ->assertJsonPath('data.full_name', '1re Primaire A')
            ->assertJsonPath('data.class_teacher_id', (string) $teacher->id)
            ->assertJsonPath('data.student_count', 2)
            ->assertJsonPath('data.capacity_exceeded', true);
    }

    public function test_bloque_le_changement_de_rattachement_tant_qu_un_eleve_actif_est_inscrit(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $cycle = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
        ]);
        $firstLevel = AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
            'label' => '1re année',
        ]);
        $secondLevel = AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $cycle->id,
            'kind' => 'niveau',
            'label' => '2e année',
            'position' => 1,
        ]);
        $classroom = Classroom::factory()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $firstLevel->id,
        ]);
        $student = Student::factory()->create(['establishment_id' => $establishment->id, 'status' => 'actif']);
        StudentEnrollment::factory()->create([
            'establishment_id' => $establishment->id,
            'student_id' => $student->id,
            'school_year_id' => $schoolYear->id,
            'classroom_id' => $classroom->id,
            'is_current' => true,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->patchJson("/api/v1/establishments/{$establishment->id}/classes/{$classroom->id}", [
            'academic_structure_node_id' => $secondLevel->id,
            'capacity' => 50,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['academic_structure_node_id']);

        $this->assertDatabaseHas('classrooms', [
            'id' => $classroom->id,
            'academic_structure_node_id' => $firstLevel->id,
            'capacity' => $classroom->capacity,
        ]);
    }
}
