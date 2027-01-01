<?php

namespace Tests\Feature\Api\V1;

use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\StudentEnrollment;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentStudentControllerTest extends PlatformApiTestCase
{
    public function test_genere_un_matricule_sequentiel_et_conserve_separement_le_numero_officiel(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);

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
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);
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
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);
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
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);

        $this->postJson(
            "/api/v1/establishments/{$establishment->id}/students",
            $this->donneesInscription($classroom),
        )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['idempotency_key']);

        $this->assertDatabaseCount('students', 0);
        $this->assertDatabaseCount('student_enrollments', 0);
    }

    public function test_met_a_jour_les_informations_identitaires_sans_modifier_le_matricule_ni_la_classe(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);
        $studentId = $this->inscrire($establishment, $this->donneesInscription($classroom))
            ->assertCreated()
            ->json('data.id');

        $this->patchJson("/api/v1/establishments/{$establishment->id}/students/{$studentId}", [
            'last_name' => 'MUKENDI',
            'post_name' => 'KABUYA',
            'first_name' => 'Mireille',
            'gender' => 'F',
            'birth_date' => '2012-04-12',
            'birth_place' => 'Kinshasa',
            'address' => 'Commune de Ngaliema',
            'numero_officiel_etat' => 'TENASOSP-2026-0012',
        ])
            ->assertOk()
            ->assertJsonPath('data.last_name', 'MUKENDI')
            ->assertJsonPath('data.post_name', 'KABUYA')
            ->assertJsonPath('data.first_name', 'Mireille')
            ->assertJsonPath('data.numero_officiel_etat', 'TENASOSP-2026-0012')
            ->assertJsonPath('data.matricule', 'CSB-26-0001')
            ->assertJsonPath('data.class_id', (string) $classroom->id);

        $this->assertDatabaseHas('students', [
            'id' => $studentId,
            'last_name' => 'MUKENDI',
            'post_name' => 'KABUYA',
            'first_name' => 'Mireille',
            'birth_place' => 'Kinshasa',
            'address' => 'Commune de Ngaliema',
            'matricule' => 'CSB-26-0001',
        ]);
    }

    public function test_renvoie_une_erreur_json_pour_une_requete_api_non_authentifiee_meme_si_le_navigateur_demande_du_html(): void
    {
        $this->get('/api/v1/establishments/1/payments/1/receipt', ['Accept' => 'text/html'])
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Unauthenticated.');
    }

    public function test_accepte_un_ancien_matricule_sans_consumer_le_compteur_botangi(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'ITM']);
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);

        $this->inscrire($establishment, $this->donneesInscription($classroom, ['matricule' => 'KIESE-2020-098']))
            ->assertCreated()
            ->assertJsonPath('data.matricule', 'KIESE-2020-098');

        $this->inscrire($establishment, $this->donneesInscription($classroom, [
            'first_name' => 'Samuel',
            'guardian' => [
                'full_name' => 'Parent de Samuel',
                'phone' => '+243812345679',
                'relation' => 'mere',
            ],
        ]))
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
        $gestionnaire = $this->connecterGestionnaireEtablissementAvecPermissions(['students.manage', 'students.view', 'guardians.view'], $establishment);

        $created = $this->inscrire($establishment, $this->donneesInscription($classroom, ['numero_officiel_etat' => 'EXETAT-2026-12345678901234']))
            ->assertCreated();
        $studentId = $created->json('data.id');

        $otherEstablishment = Establishment::factory()->create(['matricule_prefix' => 'ITM']);
        $otherClassroom = $this->creerClasseCourante($otherEstablishment);
        $this->connecterGestionnaireEtablissementAvec('students.manage', $otherEstablishment);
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

        $this->actingAs($gestionnaire, 'sanctum');

        $this->getJson("/api/v1/establishments/{$establishment->id}/students")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.matricule', 'CSB-26-0001')
            ->assertJsonPath('data.0.class_name', '1re A');

        $this->getJson("/api/v1/establishments/{$otherEstablishment->id}/students")
            ->assertForbidden();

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
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);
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
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);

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
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);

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
        $this->connecterGestionnaireEtablissementAvecPermissions(['students.manage', 'students.view'], $establishment);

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
        $this->connecterGestionnaireEtablissementAvec('students.manage', $establishment);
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
