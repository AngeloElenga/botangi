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
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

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
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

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
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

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

    public function test_complete_le_modele_pedagogique_sans_modifier_les_elements_existants_et_sans_doublon(): void
    {
        $establishment = Establishment::factory()->create();
        $establishment->schoolProfiles()->create(['school_type' => 'Secondaire général']);
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $humanities = AcademicStructureNode::factory()->for($schoolYear)->create([
            'kind' => 'cycle',
            'label' => 'Humanités générales',
        ]);
        $legacyLevel = AcademicStructureNode::factory()->for($schoolYear)->create([
            'parent_id' => $humanities->id,
            'kind' => 'niveau',
            'label' => '1re année',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $url = "/api/v1/establishments/{$establishment->id}/school-years/{$schoolYear->id}/structure/complete-template";

        $this->postJson($url)
            ->assertOk()
            ->assertJsonPath('data.created_count', 15)
            ->assertJsonPath('data.template_available', true);

        $this->assertDatabaseHas('academic_structure_nodes', [
            'id' => $legacyLevel->id,
            'school_year_id' => $schoolYear->id,
            'label' => '1re année',
        ]);
        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'kind' => 'option',
            'label' => 'Biologie-Chimie',
        ]);
        $this->assertDatabaseCount('academic_structure_nodes', 17);

        $this->postJson($url)
            ->assertOk()
            ->assertJsonPath('data.created_count', 0)
            ->assertJsonPath('data.template_available', true);

        $this->assertDatabaseCount('academic_structure_nodes', 17);
    }

    public function test_propose_un_socle_itm_a2_sans_imposer_une_filiere(): void
    {
        $establishment = Establishment::factory()->create();
        $establishment->schoolProfiles()->create(['school_type' => 'Institut technique médical (ITM)']);
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $url = "/api/v1/establishments/{$establishment->id}/school-years/{$schoolYear->id}/structure/complete-template";

        $this->postJson($url)
            ->assertOk()
            ->assertJsonPath('data.created_count', 2)
            ->assertJsonPath('data.template_available', true);

        $cycle = AcademicStructureNode::query()
            ->where('school_year_id', $schoolYear->id)
            ->whereNull('parent_id')
            ->where('kind', 'cycle')
            ->where('label', 'Humanités techniques (ITM)')
            ->firstOrFail();

        $this->assertDatabaseHas('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'parent_id' => $cycle->id,
            'kind' => 'section',
            'label' => 'Sciences de santé',
        ]);
        $this->assertDatabaseMissing('academic_structure_nodes', [
            'school_year_id' => $schoolYear->id,
            'kind' => 'filiere',
        ]);
        $this->assertDatabaseCount('academic_structure_nodes', 2);

        $this->postJson($url)
            ->assertOk()
            ->assertJsonPath('data.created_count', 0)
            ->assertJsonPath('data.template_available', true);

        $this->assertDatabaseCount('academic_structure_nodes', 2);
    }
}
