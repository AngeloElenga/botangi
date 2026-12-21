<?php

namespace Tests\Feature;

use App\Console\Commands\ProcessAcademicPeriods;
use App\Models\Establishment;
use App\Models\SchoolYear;
use Carbon\Carbon;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class AcademicPeriodCalendarHierarchyTest extends PlatformApiTestCase
{
    public function test_genere_un_calendrier_semestriel_imbrique_de_maniere_idempotente(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);
        $url = "/api/v1/establishments/{$establishment->id}/academic-periods/generate-standard";

        $this->postJson($url, ['school_year_id' => $schoolYear->id, 'regime' => 'semestriel'])
            ->assertOk()
            ->assertJsonPath('data.created_count', 8);
        $this->postJson($url, ['school_year_id' => $schoolYear->id, 'regime' => 'semestriel'])
            ->assertOk()
            ->assertJsonPath('data.created_count', 0);

        $this->assertSame(2, $schoolYear->academicPeriods()->where('type', 'SEMESTRE')->whereNull('parent_id')->count());
        $this->assertSame(6, $schoolYear->academicPeriods()->whereIn('type', ['PERIODE', 'EXAMEN'])->whereNotNull('parent_id')->count());
    }

    public function test_convertit_les_anciennes_periodes_plates_sans_creer_de_doublons(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        foreach ([
            ['SEMESTRE', 'Premier semestre', 1],
            ['PERIODE', '1re période', 2],
            ['PERIODE', '2e période', 3],
            ['EXAMEN', 'Examen premier semestre', 4],
            ['SEMESTRE', 'Deuxième semestre', 5],
            ['PERIODE', '3e période', 6],
            ['PERIODE', '4e période', 7],
            ['EXAMEN', 'Examen deuxième semestre', 8],
        ] as [$type, $label, $position]) {
            $schoolYear->academicPeriods()->create([
                'type' => $type,
                'label' => $label,
                'position' => $position,
            ]);
        }
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-periods/generate-standard", [
            'school_year_id' => $schoolYear->id,
            'regime' => 'semestriel',
        ])->assertOk()->assertJsonPath('data.created_count', 0);

        $this->assertSame(8, $schoolYear->academicPeriods()->count());
        $this->assertDatabaseHas('academic_periods', [
            'school_year_id' => $schoolYear->id,
            'label' => '1re Période (P1)',
            'type' => 'PERIODE',
            'parent_id' => $schoolYear->academicPeriods()->where('label', '1er Semestre')->value('id'),
        ]);
    }

    public function test_refuse_une_periode_enfant_hors_des_dates_de_son_semestre(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create([
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
        ]);
        $semester = $schoolYear->academicPeriods()->create([
            'type' => 'SEMESTRE',
            'label' => '1er Semestre',
            'position' => 1,
            'start_date' => '2026-09-01',
            'end_date' => '2027-01-31',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-periods", [
            'school_year_id' => $schoolYear->id,
            'parent_id' => $semester->id,
            'type' => 'PERIODE',
            'label' => 'Période hors semestre',
            'position' => 2,
            'start_date' => '2027-01-01',
            'end_date' => '2027-02-02',
        ])->assertUnprocessable()->assertJsonValidationErrors(['end_date']);
    }

    public function test_cloturer_un_semestre_cloture_ses_periodes_enfants(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $semester = $schoolYear->academicPeriods()->create([
            'type' => 'SEMESTRE',
            'label' => '1er Semestre',
            'position' => 1,
            'start_date' => '2026-09-01',
            'end_date' => '2027-01-31',
        ]);
        $child = $schoolYear->academicPeriods()->create([
            'parent_id' => $semester->id,
            'type' => 'PERIODE',
            'label' => 'Période 1',
            'position' => 2,
            'start_date' => '2026-09-01',
            'end_date' => '2026-11-15',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->patchJson("/api/v1/establishments/{$establishment->id}/academic-periods/{$semester->id}", [
            'is_open' => false,
        ])->assertOk();

        $this->assertDatabaseHas('academic_periods', [
            'id' => $child->id,
            'is_open' => false,
            'closure_type' => 'manuelle',
        ]);
    }

    public function test_la_cloture_automatique_d_un_semestre_cloture_ses_enfants(): void
    {
        $this->travelTo(Carbon::parse('2026-06-05 08:00:00', 'Africa/Kinshasa'));
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $semester = $schoolYear->academicPeriods()->create([
            'type' => 'SEMESTRE',
            'label' => '2e Semestre',
            'position' => 1,
            'end_date' => '2026-06-05',
            'is_open' => true,
        ]);
        $child = $schoolYear->academicPeriods()->create([
            'parent_id' => $semester->id,
            'type' => 'PERIODE',
            'label' => 'Période 4',
            'position' => 2,
            'end_date' => '2026-06-30',
            'is_open' => true,
        ]);

        app(ProcessAcademicPeriods::class)->handle();

        $this->assertDatabaseHas('academic_periods', [
            'id' => $semester->id,
            'is_open' => false,
            'closure_type' => 'automatique',
        ]);
        $this->assertDatabaseHas('academic_periods', [
            'id' => $child->id,
            'is_open' => false,
            'closure_type' => 'automatique',
        ]);
    }
}
