<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\Establishment;
use App\Models\Permission;
use App\Models\Role;
use App\Models\SchoolYear;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class SchoolYearControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_cree_une_annee_courante_et_archive_la_precedente(): void
    {
        $establishment = Establishment::factory()->create();
        $previousYear = $establishment->schoolYears()->create([
            'label' => '2025-2026',
            'is_current' => true,
        ]);
        $this->connecterAdministrateurAvec('settings.manage');

        $response = $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => ' 2026-2027 ',
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
            'is_current' => true,
        ]);

        $response
            ->assertCreated()
            ->assertJsonPath('data.label', '2026-2027')
            ->assertJsonPath('data.is_current', true);

        $this->assertDatabaseHas('school_years', [
            'establishment_id' => $establishment->id,
            'label' => '2026-2027',
            'is_current' => true,
        ]);
        $this->assertDatabaseHas('school_years', [
            'id' => $previousYear->id,
            'is_current' => false,
        ]);
    }

    public function test_refuse_une_periode_inversee_avec_422_sans_modifier_la_base(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterAdministrateurAvec('settings.manage');

        $response = $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
            'start_date' => '2027-06-30',
            'end_date' => '2026-09-01',
            'is_current' => true,
        ]);

        $response
            ->assertUnprocessable()
            ->assertJsonPath('errors.end_date.0', 'La date de fin doit être égale ou postérieure à la date de début.');

        $this->assertDatabaseMissing('school_years', [
            'establishment_id' => $establishment->id,
            'label' => '2026-2027',
        ]);
    }

    public function test_refuse_la_modification_d_une_annee_d_un_autre_etablissement_avec_404(): void
    {
        $routeEstablishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $otherYear = SchoolYear::factory()->for($otherEstablishment)->create([
            'label' => '2026-2027',
            'is_current' => false,
        ]);
        $this->connecterAdministrateurAvec('settings.manage');

        $this->patchJson(
            "/api/v1/establishments/{$routeEstablishment->id}/school-years/{$otherYear->id}",
            ['is_current' => true],
        )->assertNotFound();

        $this->assertDatabaseHas('school_years', [
            'id' => $otherYear->id,
            'is_current' => false,
        ]);
    }

    public function test_refuse_un_visiteur_non_authentifie_avec_401(): void
    {
        $establishment = Establishment::factory()->create();

        $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertUnauthorized();

        $this->assertDatabaseMissing('school_years', [
            'establishment_id' => $establishment->id,
            'label' => '2026-2027',
        ]);
    }

    public function test_refuse_une_action_sans_permission_avec_403(): void
    {
        $establishment = Establishment::factory()->create();
        $this->actingAs(User::factory()->create(['is_active' => true]), 'sanctum');

        $this->postJson("/api/v1/establishments/{$establishment->id}/school-years", [
            'label' => '2026-2027',
        ])->assertForbidden();

        $this->assertDatabaseMissing('school_years', [
            'establishment_id' => $establishment->id,
            'label' => '2026-2027',
        ]);
    }

    private function connecterAdministrateurAvec(string $permissionCode): void
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::factory()->create(['scope' => Role::SCOPE_PLATFORM]);
        $permission = Permission::factory()->create(['code' => $permissionCode]);

        $role->permissions()->attach($permission);
        $user->platformRoles()->attach($role, [
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($user, 'sanctum');
    }
}
