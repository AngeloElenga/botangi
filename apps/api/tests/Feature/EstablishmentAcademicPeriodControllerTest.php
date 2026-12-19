<?php

namespace Tests\Feature;

use App\Models\Establishment;
use App\Models\SchoolYear;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentAcademicPeriodControllerTest extends PlatformApiTestCase
{
    public function test_le_gestionnaire_cree_une_periode_librement_nomme_pour_une_annee(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-periods", [
            'school_year_id' => $schoolYear->id,
            'label' => '  Semestre A  ',
            'position' => 1,
        ])
            ->assertCreated()
            ->assertJsonPath('data.label', 'Semestre A')
            ->assertJsonPath('data.position', 1)
            ->assertJsonPath('data.is_open', true);

        $this->assertDatabaseHas('academic_periods', [
            'school_year_id' => $schoolYear->id,
            'label' => 'Semestre A',
            'position' => 1,
            'is_open' => true,
        ]);
    }

    public function test_refuse_une_periode_rattachee_a_une_autre_ecole(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $otherSchoolYear = SchoolYear::factory()->for($otherEstablishment)->create();
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-periods", [
            'school_year_id' => $otherSchoolYear->id,
            'label' => 'Période externe',
            'position' => 1,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['school_year_id']);

        $this->assertDatabaseCount('academic_periods', 0);
        $this->assertModelExists($schoolYear);
    }

    public function test_le_gestionnaire_peut_cloturer_une_periode_et_la_rouvrir(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $period = $schoolYear->academicPeriods()->create([
            'label' => 'Période de révision',
            'position' => 1,
            'is_open' => true,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->patchJson("/api/v1/establishments/{$establishment->id}/academic-periods/{$period->id}", [
            'is_open' => false,
        ])
            ->assertOk()
            ->assertJsonPath('data.is_open', false);

        $this->assertDatabaseHas('academic_periods', ['id' => $period->id, 'is_open' => false]);
    }
}
