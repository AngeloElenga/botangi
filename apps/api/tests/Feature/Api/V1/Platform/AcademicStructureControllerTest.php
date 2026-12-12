<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\AcademicStructureNode;
use App\Models\Establishment;
use App\Models\SchoolYear;

class AcademicStructureControllerTest extends PlatformApiTestCase
{
    public function test_cree_une_filiere_personnalisee_dans_l_annee_scolaire(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $parent = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'niveau',
            'label' => '4e année',
        ]);
        $this->connecterAdministrateurAvec('settings.manage');

        $this->postJson("/api/v1/establishments/{$establishment->id}/school-years/{$schoolYear->id}/structure", [
            'parent_id' => $parent->id,
            'kind' => 'filiere',
            'label' => '  Sciences infirmières  ',
            'position' => 2,
        ])
            ->assertCreated()
            ->assertJsonPath('data.label', 'Sciences infirmières')
            ->assertJsonPath('data.kind', 'filiere')
            ->assertJsonPath('data.parent_id', (string) $parent->id);

        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'parent_id' => $parent->id,
            'kind' => 'filiere',
            'label' => 'Sciences infirmières',
        ]);
    }

    public function test_refuse_un_parent_rattache_a_une_autre_annee_avec_422(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $otherSchoolYear = SchoolYear::factory()->for($establishment)->create();
        $parent = AcademicStructureNode::factory()->for($otherSchoolYear)->create();
        $this->connecterAdministrateurAvec('settings.manage');

        $this->postJson("/api/v1/establishments/{$establishment->id}/school-years/{$schoolYear->id}/structure", [
            'parent_id' => $parent->id,
            'kind' => 'filiere',
            'label' => 'Option externe',
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.parent_id.0', 'Le parent choisi doit appartenir à la même année scolaire.');

        $this->assertDatabaseMissing('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'label' => 'Option externe',
        ]);
    }

    public function test_refuse_une_mise_a_jour_sans_champ_avec_422(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $node = AcademicStructureNode::factory()->for($schoolYear)->create();
        $this->connecterAdministrateurAvec('settings.manage');

        $this->patchJson(
            "/api/v1/establishments/{$establishment->id}/academic-structure-nodes/{$node->id}",
            [],
        )
            ->assertUnprocessable()
            ->assertJsonPath('errors.academic_structure_node.0', 'Au moins un champ doit être modifié.');

        $this->assertDatabaseHas('academic_structure_nodes', [
            'id' => $node->id,
            'label' => $node->label,
        ]);
    }
}
