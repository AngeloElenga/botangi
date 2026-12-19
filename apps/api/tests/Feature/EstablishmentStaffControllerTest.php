<?php

namespace Tests\Feature;

use App\Models\Establishment;
use App\Models\StaffFunction;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentStaffControllerTest extends PlatformApiTestCase
{
    public function test_cree_un_membre_du_personnel_avec_un_matricule_botangi(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $staffFunction = $this->creerFonction($establishment);
        $this->connecterGestionnaireEtablissementAvecPermissions(['staff.view', 'staff.manage'], $establishment);

        $this->creerMembre($establishment, $this->donneesPersonnel($staffFunction))->assertCreated()
            ->assertJsonPath('data.matricule', 'CSB-P-000001')
            ->assertJsonPath('data.function_label', 'Enseignant')
            ->assertJsonPath('data.first_name', 'Aline')
            ->assertJsonPath('data.hired_at', now()->subYears(2)->toDateString());

        $this->assertDatabaseCount('staff_members', 1);
        $this->assertDatabaseHas('staff_matricule_counters', [
            'establishment_id' => $establishment->id,
            'last_number' => 1,
        ]);
    }

    public function test_rejoue_la_creation_du_personnel_sans_creer_un_doublon(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $staffFunction = $this->creerFonction($establishment);
        $this->connecterGestionnaireEtablissementAvec('staff.manage', $establishment);
        $idempotencyKey = (string) Str::uuid();
        $data = $this->donneesPersonnel($staffFunction);

        $id = $this->creerMembre($establishment, $data, $idempotencyKey)->assertCreated()->json('data.id');
        $this->creerMembre($establishment, $data, $idempotencyKey)
            ->assertOk()
            ->assertJsonPath('data.id', $id)
            ->assertJsonPath('data.matricule', 'CSB-P-000001');

        $this->assertDatabaseCount('staff_members', 1);
        $this->assertDatabaseCount('staff_matricule_counters', 1);
    }

    public function test_refuse_une_fonction_appartenant_a_un_autre_etablissement(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $foreignFunction = $this->creerFonction($otherEstablishment);
        $this->connecterGestionnaireEtablissementAvec('staff.manage', $establishment);

        $this->creerMembre($establishment, $this->donneesPersonnel($foreignFunction))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['staff_function_id']);

        $this->assertDatabaseCount('staff_members', 0);
    }

    public function test_refuse_l_acces_sans_permission_de_gestion_du_personnel(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('students.view', $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/staff")->assertForbidden();
        $this->assertDatabaseCount('staff_members', 0);
    }

    public function test_refuse_a_un_administrateur_botangi_l_acces_au_personnel_scolaire(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterAdministrateurAvec('staff.view');

        $this->getJson("/api/v1/establishments/{$establishment->id}/staff")
            ->assertForbidden()
            ->assertJsonPath('message', 'Un administrateur BOTANGI ne peut pas accéder à l’espace d’un établissement.');
    }

    public function test_un_etablissement_ne_peut_ni_lister_ni_modifier_le_personnel_d_un_autre(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $otherEstablishment = Establishment::factory()->create(['matricule_prefix' => 'ITM']);
        $otherFunction = $this->creerFonction($otherEstablishment);
        $otherStaff = $otherEstablishment->staffMembers()->create([
            'staff_function_id' => $otherFunction->id,
            'matricule' => 'ITM-P-000001',
            'last_name' => 'KABUYA',
            'first_name' => 'Jean',
            'gender' => 'M',
            'phone' => '+243812345679',
            'status' => 'actif',
            'scheduled_start' => '07:30',
            'scheduled_end' => '15:30',
            'hired_at' => now()->subYear()->toDateString(),
        ]);
        $this->connecterGestionnaireEtablissementAvecPermissions(['staff.view', 'staff.manage'], $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/staff")
            ->assertOk()
            ->assertJsonCount(0, 'data');
        $this->patchJson("/api/v1/establishments/{$establishment->id}/staff/{$otherStaff->id}", [
            ...$this->donneesPersonnel($this->creerFonction($establishment)),
        ])->assertNotFound();

        $this->assertDatabaseHas('staff_members', [
            'id' => $otherStaff->id,
            'establishment_id' => $otherEstablishment->id,
            'first_name' => 'Jean',
        ]);
    }

    public function test_le_matricule_automatique_saute_un_matricule_importe_deja_utilise(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $function = $this->creerFonction($establishment);
        $establishment->staffMembers()->create([
            'staff_function_id' => $function->id,
            'matricule' => 'CSB-P-000001',
            'last_name' => 'KABUYA',
            'first_name' => 'Jean',
            'gender' => 'M',
            'phone' => '+243812345679',
            'status' => 'actif',
            'scheduled_start' => '07:30',
            'scheduled_end' => '15:30',
            'hired_at' => now()->subYear()->toDateString(),
        ]);
        $this->connecterGestionnaireEtablissementAvec('staff.manage', $establishment);

        $this->creerMembre($establishment, $this->donneesPersonnel($function))
            ->assertCreated()
            ->assertJsonPath('data.matricule', 'CSB-P-000002');

        $this->assertDatabaseHas('staff_matricule_counters', [
            'establishment_id' => $establishment->id,
            'last_number' => 2,
        ]);
        $this->assertDatabaseCount('staff_members', 2);
    }

    private function creerFonction(Establishment $establishment): StaffFunction
    {
        return $establishment->staffFunctions()->create([
            'label' => 'Enseignant',
            'category' => 'enseignant',
            'is_active' => true,
        ]);
    }

    /** @return array<string, mixed> */
    private function donneesPersonnel(StaffFunction $staffFunction): array
    {
        return [
            'staff_function_id' => $staffFunction->id,
            'last_name' => 'MUKENDI',
            'first_name' => 'Aline',
            'gender' => 'F',
            'phone' => '+243812345678',
            'email' => 'aline@example.cd',
            'status' => 'actif',
            'scheduled_start' => '07:30',
            'scheduled_end' => '15:30',
            'hired_at' => now()->subYears(2)->toDateString(),
        ];
    }

    /** @param array<string, mixed> $data */
    private function creerMembre(Establishment $establishment, array $data, ?string $key = null): TestResponse
    {
        return $this->postJson(
            "/api/v1/establishments/{$establishment->id}/staff",
            $data,
            ['Idempotency-Key' => $key ?? (string) Str::uuid()],
        );
    }
}
