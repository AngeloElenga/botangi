<?php

namespace Tests\Feature;

use App\Console\Commands\ProcessAcademicPeriods;
use App\Models\Establishment;
use App\Models\SchoolYear;
use Carbon\Carbon;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentAcademicPeriodControllerTest extends PlatformApiTestCase
{
    public function test_le_gestionnaire_cree_une_periode_avec_ses_dates(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create([
            'is_current' => true,
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-periods", [
            'school_year_id' => $schoolYear->id,
            'label' => '  Semestre A  ',
            'position' => 1,
            'start_date' => '2026-09-01',
            'end_date' => '2027-01-31',
        ])
            ->assertCreated()
            ->assertJsonPath('data.label', 'Semestre A')
            ->assertJsonPath('data.position', 1)
            ->assertJsonPath('data.start_date', '2026-09-01')
            ->assertJsonPath('data.end_date', '2027-01-31')
            ->assertJsonPath('data.is_open', true);

        $this->assertDatabaseHas('academic_periods', [
            'school_year_id' => $schoolYear->id,
            'label' => 'Semestre A',
            'position' => 1,
            'start_date' => '2026-09-01',
            'end_date' => '2027-01-31',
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
            'start_date' => '2026-09-01',
            'end_date' => '2027-01-31',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['school_year_id']);

        $this->assertDatabaseCount('academic_periods', 0);
        $this->assertModelExists($schoolYear);
    }

    public function test_autorise_les_periodes_chevauchantes_mais_refuse_une_date_hors_annee_scolaire(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create([
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
        ]);
        $schoolYear->academicPeriods()->create([
            'label' => 'Premier semestre',
            'position' => 1,
            'start_date' => '2026-09-01',
            'end_date' => '2027-01-31',
            'is_open' => true,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-periods", [
            'school_year_id' => $schoolYear->id,
            'label' => 'Période qui chevauche',
            'position' => 2,
            'start_date' => '2027-01-31',
            'end_date' => '2027-03-01',
        ])
            ->assertCreated();

        $this->postJson("/api/v1/establishments/{$establishment->id}/academic-periods", [
            'school_year_id' => $schoolYear->id,
            'label' => 'Période hors année',
            'position' => 3,
            'start_date' => '2027-07-01',
            'end_date' => '2027-07-15',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['start_date']);

        $this->assertDatabaseCount('academic_periods', 2);
    }

    public function test_le_gestionnaire_peut_cloturer_manuellement_une_periode(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $period = $schoolYear->academicPeriods()->create([
            'label' => 'Période de révision',
            'position' => 1,
            'start_date' => '2026-09-01',
            'end_date' => '2027-01-31',
            'is_open' => true,
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->patchJson("/api/v1/establishments/{$establishment->id}/academic-periods/{$period->id}", [
            'is_open' => false,
        ])
            ->assertOk()
            ->assertJsonPath('data.is_open', false)
            ->assertJsonPath('data.closure_type', 'manuelle');

        $this->assertDatabaseHas('academic_periods', [
            'id' => $period->id,
            'is_open' => false,
            'closure_type' => 'manuelle',
        ]);
    }

    public function test_ne_rouvre_pas_une_periode_dont_la_date_est_passee(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $period = $schoolYear->academicPeriods()->create([
            'label' => 'Période terminée',
            'position' => 1,
            'start_date' => '2026-09-01',
            'end_date' => '2026-12-01',
            'is_open' => false,
            'closed_at' => now(),
            'closure_type' => 'manuelle',
        ]);
        $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        $this->patchJson("/api/v1/establishments/{$establishment->id}/academic-periods/{$period->id}", [
            'is_open' => true,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['is_open']);
    }

    public function test_rappelle_trois_jours_avant_et_cloture_a_la_date_de_fin_sans_doublon(): void
    {
        $this->travelTo(Carbon::parse('2026-06-01 23:30:00', 'UTC'));
        $establishment = Establishment::factory()->create();
        $schoolYear = SchoolYear::factory()->for($establishment)->create();
        $period = $schoolYear->academicPeriods()->create([
            'label' => 'Deuxième semestre',
            'position' => 2,
            'start_date' => '2026-03-01',
            'end_date' => '2026-06-05',
            'is_open' => true,
        ]);
        $user = $this->connecterGestionnaireEtablissementAvec('settings.manage', $establishment);

        app(ProcessAcademicPeriods::class)->handle();
        app(ProcessAcademicPeriods::class)->handle();

        $this->assertDatabaseCount('notifications', 1);
        $this->assertSame(1, $user->notifications()->count());
        $this->assertStringContainsString('3 jour(s)', $user->notifications()->first()->data['body']);
        $this->assertDatabaseHas('academic_periods', [
            'id' => $period->id,
            'is_open' => true,
            'closing_notice_sent_at' => now(),
        ]);

        $this->travelTo(Carbon::parse('2026-06-05 08:00:00', 'Africa/Kinshasa'));
        app(ProcessAcademicPeriods::class)->handle();

        $this->assertDatabaseHas('academic_periods', [
            'id' => $period->id,
            'is_open' => false,
            'closure_type' => 'automatique',
        ]);
    }
}
