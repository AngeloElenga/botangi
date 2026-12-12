<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;

class ClassroomControllerTest extends PlatformApiTestCase
{
    public function test_cree_une_classe_associee_a_une_structure_active(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $node = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'niveau',
            'label' => 'Première',
        ]);
        $this->connecterAdministrateurAvec('settings.manage');

        $this->postJson("/api/v1/establishments/{$establishment->id}/classes", [
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $node->id,
            'name' => '  Première A  ',
            'capacity' => 45,
        ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Première A')
            ->assertJsonPath('data.capacity', 45)
            ->assertJsonPath('data.structure_label', 'Première');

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
        $node = AcademicStructureNode::factory()->for($schoolYear)->create();
        Classroom::factory()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $node->id,
            'name' => 'Première A',
        ]);
        $this->connecterAdministrateurAvec('settings.manage');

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

    public function test_refuse_un_element_inactif_avec_422(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $node = AcademicStructureNode::factory()->for($schoolYear)->create([
            'is_active' => false,
        ]);
        $this->connecterAdministrateurAvec('settings.manage');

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
}
