<?php

namespace Tests\Feature;

use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Derogation;
use App\Models\Establishment;
use App\Models\Guardian;
use App\Models\Student;
use App\Models\StudentEnrollment;
use App\Models\User;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class FinancialDerogationFlowTest extends PlatformApiTestCase
{
    public function test_le_parent_demande_une_derogation_et_l_ecole_peut_l_approuver_avec_un_billet_verifiable(): void
    {
        [$establishment, $student, $parent] = $this->creerFamille();
        $this->actingAs($parent, 'sanctum')
            ->postJson('/api/v1/guardian/children/'.$student->getKey().'/derogations', [
                'subject' => 'ACCES_EXAMENS',
                'reason' => 'Je demande un délai pour régler les frais scolaires.',
                'promised_payment_date' => now()->addDays(5)->toDateString(),
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'EN_ATTENTE')
            ->assertJsonPath('data.request_channel', 'APP_PARENT');
        $derogation = Derogation::query()->firstOrFail();

        $this->connecterGestionnaireEtablissementAvec('finance.manage', $establishment);
        $this->postJson('/api/v1/establishments/'.$establishment->getKey().'/derogations/'.$derogation->getKey().'/approve', [
            'approved_expiry_date' => now()->addDays(10)->toDateString(),
            'decision_comment' => 'Accordé par la direction.',
        ])->assertOk()->assertJsonPath('data.status', 'APPROUVEE');

        $this->actingAs($parent, 'sanctum');
        $ticket = $this->getJson('/api/v1/guardian/derogations/'.$derogation->getKey().'/ticket')
            ->assertOk()
            ->assertJsonPath('data.student_id', (string) $student->getKey())
            ->json('data.verification_path');
        $this->getJson($ticket)
            ->assertOk()
            ->assertJsonPath('data.status', 'APPROUVEE')
            ->assertJsonPath('data.student_matricule', $student->matricule);
    }

    public function test_un_parent_ne_peut_pas_demander_une_derogation_pour_un_eleve_non_associe(): void
    {
        [$establishment, , $parent] = $this->creerFamille();
        $other = Student::factory()->create(['establishment_id' => $establishment->getKey()]);

        $this->actingAs($parent, 'sanctum')
            ->postJson('/api/v1/guardian/children/'.$other->getKey().'/derogations', [
                'subject' => 'GLOBAL',
                'reason' => 'Demande qui ne doit pas atteindre un autre élève.',
            ])
            ->assertNotFound();
        $this->assertDatabaseCount('derogations', 0);
    }

    public function test_le_personnel_peut_enregistrer_une_derogation_recue_au_guichet(): void
    {
        [$establishment, $student] = $this->creerFamille();
        $this->connecterGestionnaireEtablissementAvec('finance.manage', $establishment);

        $this->postJson('/api/v1/establishments/'.$establishment->getKey().'/derogations/manual', [
            'student_id' => $student->getKey(),
            'request_channel' => 'GUICHET_PHYSIQUE',
            'subject' => 'GLOBAL',
            'reason' => 'Le parent a déposé sa demande au bureau de la direction.',
        ])->assertCreated()->assertJsonPath('data.status', 'APPROUVEE');

        $this->assertDatabaseHas('derogations', ['request_channel' => 'GUICHET_PHYSIQUE', 'status' => 'APPROUVEE']);
    }

    public function test_une_derogation_accordee_passe_a_expiree_apres_sa_date_de_fin(): void
    {
        [$establishment, , $parent] = $this->creerFamille();
        $enrollment = $establishment->studentEnrollments()->firstOrFail();
        $derogation = Derogation::query()->create([
            'establishment_id' => $establishment->getKey(),
            'school_year_id' => $enrollment->school_year_id,
            'student_enrollment_id' => $enrollment->getKey(),
            'requester_user_id' => $parent->getKey(),
            'request_channel' => 'APP_PARENT',
            'subject' => 'GLOBAL',
            'reason' => 'Dérogation temporaire dont la date est dépassée.',
            'status' => 'APPROUVEE',
            'approved_expiry_date' => now()->subDay()->toDateString(),
        ]);
        $this->connecterGestionnaireEtablissementAvec('finance.view', $establishment);

        $this->getJson('/api/v1/establishments/'.$establishment->getKey().'/derogations')
            ->assertOk()
            ->assertJsonPath('data.0.status', 'EXPIREE');
        $this->assertDatabaseHas('derogations', ['id' => $derogation->getKey(), 'status' => 'EXPIREE']);
    }

    /** @return array{Establishment, Student, User} */
    private function creerFamille(): array
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'GSK']);
        $schoolYear = $establishment->schoolYears()->create([
            'label' => '2026-2027', 'start_date' => '2026-09-01', 'end_date' => '2027-07-01', 'is_current' => true,
        ]);
        $node = AcademicStructureNode::factory()->create(['school_year_id' => $schoolYear->getKey()]);
        $classroom = Classroom::factory()->create([
            'establishment_id' => $establishment->getKey(), 'school_year_id' => $schoolYear->getKey(),
            'academic_structure_node_id' => $node->getKey(),
        ]);
        $student = Student::factory()->create(['establishment_id' => $establishment->getKey()]);
        StudentEnrollment::factory()->create([
            'establishment_id' => $establishment->getKey(), 'school_year_id' => $schoolYear->getKey(),
            'classroom_id' => $classroom->getKey(), 'student_id' => $student->getKey(), 'is_current' => true,
        ]);
        $parent = User::factory()->create(['is_active' => true]);
        $guardian = Guardian::factory()->create(['user_id' => $parent->getKey()]);
        $guardian->students()->attach($student, ['relation' => 'mere', 'is_primary' => true]);

        return [$establishment, $student, $parent];
    }
}
