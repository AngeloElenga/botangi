<?php

namespace Tests\Feature\Api\V1;

use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\Organization;
use App\Models\Permission;
use App\Models\Role;
use App\Models\SchoolFee;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentEnrollment;
use App\Models\StudentFeeCharge;
use App\Models\User;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class DashboardControllerTest extends PlatformApiTestCase
{
    public function test_etablissement_autorise_recoit_ses_indicateurs_et_devises_separees(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('school.dashboard', $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/dashboard")
            ->assertOk()
            ->assertJsonPath('data.students', 0)
            ->assertJsonPath('data.finance', null)
            ->assertJsonPath('data.cash_balance', null);
    }

    public function test_tableau_etablissement_calcule_les_eleves_et_frais_de_l_annee_courante(): void
    {
        $establishment = Establishment::factory()->create();
        $year = SchoolYear::factory()->for($establishment)->create(['is_current' => true]);
        $classroom = Classroom::factory()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $year->id,
        ]);
        $student = Student::factory()->create([
            'establishment_id' => $establishment->id,
            'gender' => 'F',
            'status' => 'actif',
        ]);
        StudentEnrollment::factory()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $year->id,
            'classroom_id' => $classroom->id,
            'student_id' => $student->id,
            'is_current' => true,
        ]);
        $usdFee = SchoolFee::factory()->forSchoolYear($year)->create(['currency' => 'USD']);
        $cdfFee = SchoolFee::factory()->forSchoolYear($year)->create(['currency' => 'CDF']);
        StudentFeeCharge::factory()->forFeeAndStudent($usdFee, $student)->create(['amount' => 75, 'currency' => 'USD']);
        StudentFeeCharge::factory()->forFeeAndStudent($cdfFee, $student)->create(['amount' => 125000, 'currency' => 'CDF']);
        $this->connecterGestionnaireEtablissementAvecPermissions(['school.dashboard', 'finance.view'], $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/dashboard")
            ->assertOk()
            ->assertJsonPath('data.students', 1)
            ->assertJsonPath('data.girls', 1)
            ->assertJsonPath('data.classes_total', 1)
            ->assertJsonPath('data.finance.USD.expected', 75)
            ->assertJsonPath('data.finance.CDF.expected', 125000);
    }

    public function test_un_etablissement_ne_peut_pas_lire_le_tableau_de_bord_d_un_autre(): void
    {
        $authorizedEstablishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('school.dashboard', $authorizedEstablishment);

        $this->getJson("/api/v1/establishments/{$otherEstablishment->id}/dashboard")->assertForbidden();
    }

    public function test_organisation_autorisee_recoit_les_indicateurs_de_ses_etablissements(): void
    {
        $organization = Organization::factory()->create();
        Establishment::factory()->create(['organization_id' => $organization->id]);
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::factory()->create(['scope' => Role::SCOPE_ORGANIZATION]);
        $permissions = collect(['org.dashboard', 'finance.view'])->map(
            fn (string $code): Permission => Permission::query()->firstOrCreate(
                ['code' => $code],
                ['name' => $code, 'description' => 'Permission du tableau organisation.'],
            ),
        );
        $role->permissions()->attach($permissions->pluck('id')->all());
        $user->organizationRoles()->attach($role, [
            'organization_id' => $organization->id,
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($user, 'sanctum');

        $this->getJson("/api/v1/organizations/{$organization->id}/dashboard")
            ->assertOk()
            ->assertJsonPath('data.establishments_count', 1)
            ->assertJsonPath('data.finance.CDF.outstanding', 0);
    }
}
