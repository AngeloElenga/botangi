<?php

namespace Tests\Feature\Api\V1;

use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\Permission;
use App\Models\Role;
use App\Models\StudentEnrollment;
use App\Models\User;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentStudentControllerTest extends PlatformApiTestCase
{
    public function test_genere_un_matricule_sequentiel_et_conserve_separement_le_numero_officiel(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterAdministrateurAvec('students.manage');

        $this->inscrire($establishment, $this->donneesInscription($classroom, ['numero_officiel_etat' => 'TENASOSP-2026-01842']))
            ->assertCreated()
            ->assertJsonPath('data.matricule', 'CSB-26-0001')
            ->assertJsonPath('data.numero_officiel_etat', 'TENASOSP-2026-01842');

        $this->inscrire(
            $establishment,
            $this->donneesInscription($classroom, [
                'last_name' => 'KABUYA',
                'first_name' => 'Samuel',
                'guardian' => [
                    'full_name' => 'Mireille Kabuya',
                    'phone' => '+243812345679',
                    'relation' => 'mere',
                ],
            ]),
        )
            ->assertCreated()
            ->assertJsonPath('data.matricule', 'CSB-26-0002')
            ->assertJsonPath('data.numero_officiel_etat', null);

        $this->assertDatabaseHas('student_matricule_counters', [
            'establishment_id' => $establishment->id,
            'entry_year' => 2026,
            'last_number' => 2,
        ]);
        $this->assertDatabaseCount('students', 2);
    }

    public function test_rejoue_une_inscription_sans_creer_un_second_eleve_parent_ou_mouvement(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterAdministrateurAvec('students.manage');
        $idempotencyKey = (string) Str::uuid();
        $input = $this->donneesInscription($classroom);

        $firstResponse = $this->inscrire($establishment, $input, $idempotencyKey)->assertCreated();
        $studentId = $firstResponse->json('data.id');

        $this->inscrire($establishment, $input, $idempotencyKey)
            ->assertOk()
            ->assertJsonPath('data.id', $studentId)
            ->assertJsonPath('data.matricule', 'CSB-26-0001');

        $this->assertDatabaseCount('students', 1);
        $this->assertDatabaseCount('student_enrollments', 1);
        $this->assertDatabaseCount('guardians', 1);
        $this->assertDatabaseHas('student_matricule_counters', [
            'establishment_id' => $establishment->id,
            'entry_year' => 2026,
            'last_number' => 1,
        ]);
    }

    public function test_refuse_de_reutiliser_une_cle_d_inscription_avec_des_donnees_differentes(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterAdministrateurAvec('students.manage');
        $idempotencyKey = (string) Str::uuid();

        $this->inscrire($establishment, $this->donneesInscription($classroom), $idempotencyKey)->assertCreated();

        $this->inscrire(
            $establishment,
            $this->donneesInscription($classroom, ['first_name' => 'Samuel']),
            $idempotencyKey,
        )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['idempotency_key']);

        $this->assertDatabaseCount('students', 1);
        $this->assertDatabaseCount('student_enrollments', 1);
    }

    public function test_refuse_une_inscription_sans_cle_d_idempotence(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterAdministrateurAvec('students.manage');

        $this->postJson(
            "/api/v1/establishments/{$establishment->id}/students",
            $this->donneesInscription($classroom),
        )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['idempotency_key']);

        $this->assertDatabaseCount('students', 0);
        $this->assertDatabaseCount('student_enrollments', 0);
    }

    public function test_accepte_un_ancien_matricule_sans_consumer_le_compteur_botangi(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'ITM']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterAdministrateurAvec('students.manage');

        $this->inscrire($establishment, $this->donneesInscription($classroom, ['matricule' => 'KIESE-2020-098']))
            ->assertCreated()
            ->assertJsonPath('data.matricule', 'KIESE-2020-098');

        $this->inscrire($establishment, $this->donneesInscription($classroom, ['first_name' => 'Samuel']))
            ->assertCreated()
            ->assertJsonPath('data.matricule', 'ITM-26-0001');

        $this->assertDatabaseHas('student_matricule_counters', [
            'establishment_id' => $establishment->id,
            'entry_year' => 2026,
            'last_number' => 1,
        ]);
        $this->assertDatabaseHas('students', [
            'establishment_id' => $establishment->id,
            'matricule' => 'KIESE-2020-098',
        ]);
    }

    public function test_liste_le_dossier_et_les_parents_uniquement_dans_le_bon_etablissement(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterAdministrateurAvecPermissions(['students.manage', 'students.view', 'guardians.view']);

        $created = $this->inscrire($establishment, $this->donneesInscription($classroom, ['numero_officiel_etat' => 'EXETAT-2026-12345678901234']))
            ->assertCreated();
        $studentId = $created->json('data.id');

        $otherEstablishment = Establishment::factory()->create(['matricule_prefix' => 'ITM']);
        $otherClassroom = $this->creerClasseCourante($otherEstablishment);
        $this->inscrire(
            $otherEstablishment,
            $this->donneesInscription($otherClassroom, [
                'last_name' => 'MUTOMBO',
                'guardian' => [
                    'full_name' => 'Paul Mutombo',
                    'phone' => '+243812345679',
                    'relation' => 'pere',
                ],
            ]),
        )
            ->assertCreated()
            ->assertJsonPath('data.matricule', 'ITM-26-0001');

        $this->getJson("/api/v1/establishments/{$establishment->id}/students")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.matricule', 'CSB-26-0001')
            ->assertJsonPath('data.0.class_name', '1re A');

        $this->getJson("/api/v1/establishments/{$establishment->id}/students/{$studentId}")
            ->assertOk()
            ->assertJsonPath('data.student.numero_officiel_etat', 'EXETAT-2026-12345678901234')
            ->assertJsonPath('data.guardians.0.full_name', 'Mireille Kabuya')
            ->assertJsonPath('data.enrollments.0.class_name', '1re A');

        $this->getJson("/api/v1/establishments/{$establishment->id}/guardians")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.children.0.id', $studentId);

        $this->getJson("/api/v1/establishments/{$establishment->id}/enrollments")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student_id', $studentId);
    }

    public function test_refuse_un_ancien_matricule_deja_utilise_dans_le_meme_etablissement(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'ITM']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterAdministrateurAvec('students.manage');
        $input = $this->donneesInscription($classroom, ['matricule' => 'KIESE-2020-098']);

        $this->inscrire($establishment, $input)->assertCreated();
        $this->inscrire($establishment, $input)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['matricule']);

        $this->assertDatabaseCount('students', 1);
    }

    public function test_refuse_une_inscription_si_la_classe_est_pleine(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment, 1);
        $this->connecterAdministrateurAvec('students.manage');

        $this->inscrire($establishment, $this->donneesInscription($classroom))
            ->assertCreated();
        $this->inscrire($establishment, $this->donneesInscription($classroom, ['first_name' => 'Samuel']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['class_id']);

        $this->assertDatabaseCount('students', 1);
        $this->assertDatabaseCount('guardians', 1);
    }

    public function test_refuse_une_classe_appartenant_a_un_autre_etablissement(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $otherEstablishment = Establishment::factory()->create(['matricule_prefix' => 'ITM']);
        $this->creerClasseCourante($establishment);
        $foreignClassroom = $this->creerClasseCourante($otherEstablishment);
        $this->connecterAdministrateurAvec('students.manage');

        $this->inscrire($establishment, $this->donneesInscription($foreignClassroom))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['class_id']);

        $this->assertDatabaseCount('students', 0);
    }

    public function test_conserve_l_historique_lors_d_un_changement_de_classe(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $currentClassroom = $this->creerClasseCourante($establishment);
        $targetClassroom = $this->creerAutreClasseDansL_anneeCourante($establishment);
        $this->connecterAdministrateurAvecPermissions(['students.manage', 'students.view']);

        $studentId = $this->inscrire($establishment, $this->donneesInscription($currentClassroom))
            ->assertCreated()
            ->json('data.id');
        StudentEnrollment::query()->where('student_id', $studentId)->update([
            'enrolled_at' => '2026-09-01',
        ]);

        $this->postJson(
            "/api/v1/establishments/{$establishment->id}/students/{$studentId}/class-change",
            ['class_id' => $targetClassroom->id, 'note' => 'Réorientation validée par la direction.'],
        )
            ->assertOk()
            ->assertJsonPath('data.class_id', (string) $targetClassroom->id)
            ->assertJsonPath('data.class_name', $targetClassroom->name)
            ->assertJsonPath('data.enrolled_at', '2026-09-01');

        $this->assertDatabaseCount('student_enrollments', 2);
        $this->assertDatabaseHas('student_enrollments', [
            'student_id' => $studentId,
            'classroom_id' => $currentClassroom->id,
            'is_current' => false,
        ]);
        $this->assertDatabaseHas('student_enrollments', [
            'student_id' => $studentId,
            'classroom_id' => $targetClassroom->id,
            'is_current' => true,
            'type' => 'changement_classe',
        ]);

        $this->getJson("/api/v1/establishments/{$establishment->id}/students/{$studentId}")
            ->assertOk()
            ->assertJsonPath('data.enrollments.0.class_id', (string) $targetClassroom->id)
            ->assertJsonPath('data.enrollments.0.is_current', true)
            ->assertJsonPath('data.enrollments.1.is_current', false);
    }

    public function test_enregistre_l_historique_d_un_changement_de_statut(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterAdministrateurAvec('students.manage');
        $studentId = $this->inscrire($establishment, $this->donneesInscription($classroom))
            ->assertCreated()
            ->json('data.id');

        $this->postJson(
            "/api/v1/establishments/{$establishment->id}/students/{$studentId}/status",
            ['status' => 'transfere', 'reason' => 'La famille déménage dans une autre ville.'],
        )
            ->assertOk()
            ->assertJsonPath('data.status', 'transfere');

        $this->assertDatabaseHas('students', [
            'id' => $studentId,
            'status' => 'transfere',
        ]);
        $this->assertDatabaseHas('student_status_changes', [
            'establishment_id' => $establishment->id,
            'student_id' => $studentId,
            'previous_status' => 'actif',
            'new_status' => 'transfere',
            'reason' => 'La famille déménage dans une autre ville.',
        ]);
    }

    private function creerClasseCourante(Establishment $establishment, int $capacity = 5): Classroom
    {
        $schoolYear = $establishment->schoolYears()->create([
            'label' => '2026-2027',
            'start_date' => '2026-09-01',
            'is_current' => true,
        ]);
        $node = $schoolYear->structureNodes()->create([
            'kind' => 'niveau',
            'label' => '1re année',
            'position' => 0,
            'is_active' => true,
        ]);

        return $schoolYear->classrooms()->create([
            'establishment_id' => $establishment->id,
            'academic_structure_node_id' => $node->id,
            'name' => '1re A',
            'capacity' => $capacity,
        ]);
    }

    private function creerAutreClasseDansL_anneeCourante(Establishment $establishment): Classroom
    {
        $schoolYear = $establishment->schoolYears()->where('is_current', true)->firstOrFail();
        $node = $schoolYear->structureNodes()->create([
            'kind' => 'niveau',
            'label' => '2e année',
            'position' => 1,
            'is_active' => true,
        ]);

        return $schoolYear->classrooms()->create([
            'establishment_id' => $establishment->id,
            'academic_structure_node_id' => $node->id,
            'name' => '2e A',
            'capacity' => 5,
        ]);
    }

    /** @param list<string> $permissionCodes */
    private function connecterAdministrateurAvecPermissions(array $permissionCodes): void
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::factory()->create(['scope' => Role::SCOPE_PLATFORM]);
        $permissions = collect($permissionCodes)->map(
            fn (string $code): Permission => Permission::factory()->create(['code' => $code]),
        );
        $role->permissions()->attach($permissions->pluck('id')->all());
        $user->platformRoles()->attach($role, [
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);

        $this->actingAs($user, 'sanctum');
    }

    /** @return array<string, mixed> */
    private function donneesInscription(Classroom $classroom, array $overrides = []): array
    {
        return array_replace_recursive([
            'last_name' => 'MUKENDI',
            'post_name' => 'KABUYA',
            'first_name' => 'Aline',
            'gender' => 'F',
            'birth_date' => '2012-03-11',
            'birth_place' => 'Kinshasa',
            'address' => 'Kinshasa',
            'class_id' => $classroom->id,
            'guardian' => [
                'full_name' => 'Mireille Kabuya',
                'phone' => '+243812345678',
                'relation' => 'mere',
            ],
        ], $overrides);
    }

    /** @param array<string, mixed> $data */
    private function inscrire(Establishment $establishment, array $data, ?string $idempotencyKey = null): TestResponse
    {
        return $this->postJson(
            "/api/v1/establishments/{$establishment->id}/students",
            $data,
            ['Idempotency-Key' => $idempotencyKey ?? (string) Str::uuid()],
        );
    }
}
