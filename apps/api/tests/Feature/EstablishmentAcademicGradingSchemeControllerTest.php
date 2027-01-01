<?php

namespace Tests\Feature;

use App\Models\AcademicPeriod;
use App\Models\Establishment;
use App\Models\SchoolYear;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentAcademicGradingSchemeControllerTest extends PlatformApiTestCase
{
    public function test_le_gestionnaire_enregistre_un_bareme_sans_seuil_obligatoire(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $periods = $this->creerPeriodes($schoolYear);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-grading-scheme", [
            'school_year_id' => $schoolYear->id,
            'scale_maximum' => 20,
            'source_reference' => 'Décision du conseil pédagogique',
            'period_coefficients' => [
                ['academic_period_id' => $periods[0]->id, 'coefficient' => 1],
                ['academic_period_id' => $periods[1]->id, 'coefficient' => 2],
            ],
        ])
            ->assertCreated()
            ->assertJsonPath('data.version', 1)
            ->assertJsonPath('data.scale_maximum', 20)
            ->assertJsonPath('data.pass_mark', null)
            ->assertJsonPath('data.source_reference', 'Décision du conseil pédagogique')
            ->assertJsonCount(2, 'data.period_coefficients');

        $this->assertDatabaseHas('academic_grading_schemes', [
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'version' => 1,
            'is_active' => true,
        ]);
    }

    public function test_chaque_enregistrement_cree_une_version_et_conserve_les_precedentes(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $periods = $this->creerPeriodes($schoolYear);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);
        $payload = [
            'school_year_id' => $schoolYear->id,
            'scale_maximum' => 20,
            'pass_mark' => 10,
            'source_reference' => 'Règlement interne 2026',
            'period_coefficients' => [
                ['academic_period_id' => $periods[0]->id, 'coefficient' => 1],
                ['academic_period_id' => $periods[1]->id, 'coefficient' => 1],
            ],
        ];

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-grading-scheme", $payload)->assertCreated()->assertJsonPath('data.version', 1);
        $payload['pass_mark'] = 12;
        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-grading-scheme", $payload)->assertCreated()->assertJsonPath('data.version', 2);

        $this->assertDatabaseCount('academic_grading_schemes', 2);
        $this->assertDatabaseHas('academic_grading_schemes', ['school_year_id' => $schoolYear->id, 'version' => 1, 'pass_mark' => 10, 'is_active' => false]);
        $this->assertDatabaseHas('academic_grading_schemes', ['school_year_id' => $schoolYear->id, 'version' => 2, 'pass_mark' => 12, 'is_active' => true]);
    }

    public function test_refuse_un_seuil_superieur_au_maximum_du_bareme(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $periods = $this->creerPeriodes($schoolYear);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-grading-scheme", [
            'school_year_id' => $schoolYear->id,
            'scale_maximum' => 20,
            'pass_mark' => 21,
            'source_reference' => 'Règlement interne 2026',
            'period_coefficients' => [
                ['academic_period_id' => $periods[0]->id, 'coefficient' => 1],
                ['academic_period_id' => $periods[1]->id, 'coefficient' => 1],
            ],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['pass_mark']);

        $this->assertDatabaseCount('academic_grading_schemes', 0);
    }

    public function test_refuse_un_coefficient_manquant_pour_une_periode_active(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $periods = $this->creerPeriodes($schoolYear);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-grading-scheme", [
            'school_year_id' => $schoolYear->id,
            'scale_maximum' => 20,
            'source_reference' => 'Règlement interne 2026',
            'period_coefficients' => [['academic_period_id' => $periods[0]->id, 'coefficient' => 1]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['period_coefficients']);

        $this->assertDatabaseCount('academic_grading_schemes', 0);
    }

    public function test_refuse_la_creation_sans_permission_de_gestion_des_parametres(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $periods = $this->creerPeriodes($schoolYear);
        $this->connecterGestionnaireEtablissementAvec('pedagogy.view', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-grading-scheme", [
            'school_year_id' => $schoolYear->id,
            'scale_maximum' => 20,
            'source_reference' => 'Règlement interne 2026',
            'period_coefficients' => [
                ['academic_period_id' => $periods[0]->id, 'coefficient' => 1],
                ['academic_period_id' => $periods[1]->id, 'coefficient' => 1],
            ],
        ])->assertForbidden();
    }

    /** @return array{AcademicPeriod, AcademicPeriod} */
    private function creerPeriodes(SchoolYear $schoolYear): array
    {
        $first = $schoolYear->academicPeriods()->create([
            'type' => 'PERIODE',
            'label' => 'Période 1',
            'position' => 1,
            'is_active' => true,
            'is_open' => true,
        ]);
        $second = $schoolYear->academicPeriods()->create([
            'type' => 'EXAMEN',
            'label' => 'Examen 1',
            'position' => 2,
            'is_active' => true,
            'is_open' => true,
        ]);

        return [$first, $second];
    }
}
