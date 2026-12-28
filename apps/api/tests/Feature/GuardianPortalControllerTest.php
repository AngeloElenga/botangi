<?php

namespace Tests\Feature;

use App\Models\Establishment;
use App\Models\Guardian;
use App\Models\SchoolFee;
use App\Models\Student;
use App\Models\StudentFeeCharge;
use App\Models\User;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class GuardianPortalControllerTest extends PlatformApiTestCase
{
    public function test_le_parent_connecte_voit_ses_enfants_et_leurs_soldes_separes_par_devise(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $schoolYear = $establishment->schoolYears()->create([
            'label' => '2026-2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-07-01',
            'is_current' => true,
        ]);
        $student = Student::factory()->create(['establishment_id' => $establishment->getKey()]);
        $parent = User::factory()->create(['is_active' => true]);
        $guardian = Guardian::factory()->create(['user_id' => $parent->getKey()]);
        $guardian->students()->attach($student, ['relation' => 'mere', 'is_primary' => true]);

        $usdFee = SchoolFee::factory()->forSchoolYear($schoolYear)->create(['currency' => 'USD', 'amount' => '100.00']);
        $cdfFee = SchoolFee::factory()->forSchoolYear($schoolYear)->create(['currency' => 'CDF', 'amount' => '25000.00']);
        StudentFeeCharge::factory()->forFeeAndStudent($usdFee, $student)->create(['currency' => 'USD', 'amount' => '100.00']);
        StudentFeeCharge::factory()->forFeeAndStudent($cdfFee, $student)->create(['currency' => 'CDF', 'amount' => '25000.00']);

        $this->actingAs($parent, 'sanctum')
            ->getJson('/api/v1/guardian/children')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student_id', (string) $student->getKey())
            ->assertJsonPath('data.0.amounts.USD.due', '100.00')
            ->assertJsonPath('data.0.amounts.CDF.due', '25000.00');

        $this->getJson('/api/v1/guardian/children/'.$student->getKey())
            ->assertOk()
            ->assertJsonCount(2, 'data.charges')
            ->assertJsonPath('data.amounts.USD.balance', '100.00')
            ->assertJsonPath('data.amounts.CDF.balance', '25000.00');
    }

    public function test_le_parent_ne_peut_pas_ouvrir_le_dossier_d_un_eleve_non_associe(): void
    {
        $establishment = Establishment::factory()->create();
        $parent = User::factory()->create(['is_active' => true]);
        Guardian::factory()->create(['user_id' => $parent->getKey()]);
        $student = Student::factory()->create(['establishment_id' => $establishment->getKey()]);

        $this->actingAs($parent, 'sanctum')
            ->getJson('/api/v1/guardian/children/'.$student->getKey())
            ->assertNotFound();
    }
}
