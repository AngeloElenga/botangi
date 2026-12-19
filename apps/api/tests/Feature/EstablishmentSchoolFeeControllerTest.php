<?php

namespace Tests\Feature;

use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolFee;
use App\Models\Student;
use App\Models\StudentEnrollment;
use App\Models\StudentFeeCharge;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentSchoolFeeControllerTest extends PlatformApiTestCase
{
    public function test_cree_une_grille_en_devise_choisie_et_cree_une_charge_par_inscription_courante(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvec('finance.manage', $establishment);

        $this->creerFrais($establishment, ['currency' => 'CDF', 'amount' => '25000.00'])
            ->assertCreated()
            ->assertJsonPath('data.currency', 'CDF')
            ->assertJsonPath('data.amount', '25000.00')
            ->assertJsonPath('data.expected', '25000.00');

        $this->assertDatabaseHas('student_fee_charges', [
            'establishment_id' => $establishment->getKey(),
            'student_id' => $student->getKey(),
            'amount' => '25000.00',
            'currency' => 'CDF',
        ]);
        $this->assertDatabaseCount('student_fee_charges', 1);
    }

    public function test_rejoue_la_creation_d_un_frais_sans_doubler_la_grille_ni_les_charges(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvec('finance.manage', $establishment);
        $input = $this->donneesFrais();

        $first = $this->postJson($this->url($establishment, '/fees'), $input)->assertCreated();
        $feeId = $first->json('data.id');

        $this->postJson($this->url($establishment, '/fees'), $input)
            ->assertOk()
            ->assertJsonPath('data.id', $feeId);

        $this->assertDatabaseCount('school_fees', 1);
        $this->assertDatabaseCount('student_fee_charges', 1);
    }

    public function test_applique_les_frais_existants_a_un_eleve_inscrit_plus_tard(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'students.manage'], $establishment);
        $this->creerFrais($establishment)->assertCreated();

        $this->postJson($this->url($establishment, '/students'), [
            'last_name' => 'MUKENDI',
            'post_name' => 'KABUYA',
            'first_name' => 'Aline',
            'gender' => 'F',
            'birth_date' => '2012-03-11',
            'birth_place' => 'Kinshasa',
            'address' => 'Kinshasa',
            'class_id' => $classroom->getKey(),
            'guardian' => [
                'full_name' => 'Mireille Kabuya',
                'phone' => '+243812345678',
                'relation' => 'mere',
            ],
        ], ['Idempotency-Key' => (string) Str::uuid()])->assertCreated();

        $this->assertDatabaseCount('student_fee_charges', 1);
        $this->assertDatabaseHas('student_fee_charges', [
            'establishment_id' => $establishment->getKey(),
            'school_fee_id' => SchoolFee::query()->value('id'),
            'currency' => 'USD',
        ]);
    }

    public function test_convertit_un_encaissement_cdf_en_usd_avec_le_taux_exact_du_jour(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $user = $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect'], $establishment);
        $this->creerFrais($establishment, ['amount' => '100.00'])->assertCreated();
        $charge = $establishment->studentFeeCharges()->firstOrFail();
        $date = now('Africa/Kinshasa')->toDateString();
        $establishment->exchangeRates()->create([
            'effective_date' => $date,
            'cdf_per_usd' => 2800,
            'recorded_by_user_id' => $user->getKey(),
        ]);
        $input = $this->donneesPaiement($student, $charge, [
            'amount' => '28000.00',
            'currency' => 'CDF',
        ]);

        $first = $this->postJson($this->url($establishment, '/payments'), $input)->assertCreated()
            ->assertJsonPath('data.amount_received', '28000.00')
            ->assertJsonPath('data.currency_received', 'CDF')
            ->assertJsonPath('data.amount_applied', '10.00')
            ->assertJsonPath('data.currency_applied', 'USD')
            ->assertJsonPath('data.exchange_rate', '2800.000000')
            ->assertJsonPath('data.exchange_rate_date', $date)
            ->assertJsonPath('data.exchange_rate_scope', 'etablissement');
        $receipt = $first->json('data.receipt_no');

        $establishment->exchangeRates()->where('effective_date', $date)->update(['cdf_per_usd' => 3000]);

        $this->postJson($this->url($establishment, '/payments'), $input)
            ->assertOk()
            ->assertJsonPath('data.receipt_no', $receipt)
            ->assertJsonPath('data.exchange_rate', '2800.000000');

        $this->assertDatabaseCount('student_fee_payments', 1);
        $this->assertDatabaseHas('student_fee_payments', [
            'receipt_no' => $receipt,
            'amount_applied' => '10.00',
            'exchange_rate' => '2800.000000',
        ]);
    }

    public function test_refuse_la_conversion_sans_taux_du_jour_et_ne_cree_pas_de_paiement(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect'], $establishment);
        $this->creerFrais($establishment)->assertCreated();
        $charge = $establishment->studentFeeCharges()->firstOrFail();

        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($student, $charge, [
            'amount' => '1000.00',
            'currency' => 'CDF',
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['currency'])
            ->assertJsonPath('errors.currency.0', 'Aucun taux USD/CDF de cet établissement n’est enregistré pour aujourd’hui. Saisissez le taux du jour avant de convertir ce paiement.');

        $this->assertDatabaseCount('student_fee_payments', 0);
    }

    public function test_accepte_un_paiement_dans_la_devise_du_frais_sans_taux_de_change(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect'], $establishment);
        $this->creerFrais($establishment)->assertCreated();
        $charge = $establishment->studentFeeCharges()->firstOrFail();

        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($student, $charge, ['amount' => '3.50']))
            ->assertCreated()
            ->assertJsonPath('data.amount_received', '3.50')
            ->assertJsonPath('data.amount_applied', '3.50')
            ->assertJsonPath('data.currency_received', 'USD')
            ->assertJsonPath('data.exchange_rate', null)
            ->assertJsonPath('data.exchange_rate_date', null);

        $this->assertDatabaseCount('student_fee_payments', 1);
    }

    public function test_refuse_un_paiement_qui_depasse_le_solde_restant(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect'], $establishment);
        $this->creerFrais($establishment, ['amount' => '20.00'])->assertCreated();
        $charge = $establishment->studentFeeCharges()->firstOrFail();

        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($student, $charge, ['amount' => '20.01']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['amount']);

        $this->assertDatabaseCount('student_fee_payments', 0);
    }

    public function test_annule_un_paiement_en_conservant_le_recu_et_retablit_le_solde(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect', 'finance.cancel', 'finance.view'], $establishment);
        $this->creerFrais($establishment, ['amount' => '20.00'])->assertCreated();
        $charge = $establishment->studentFeeCharges()->firstOrFail();
        $payment = $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($student, $charge, ['amount' => '5.00']))
            ->assertCreated();
        $paymentId = $payment->json('data.id');

        $this->postJson($this->url($establishment, "/payments/{$paymentId}/cancel"), ['reason' => 'Erreur de saisie'])
            ->assertNoContent();

        $this->assertDatabaseHas('student_fee_payments', [
            'id' => $paymentId,
            'status' => 'annule',
            'cancel_reason' => 'Erreur de saisie',
        ]);
        $this->getJson($this->url($establishment, '/balances'))
            ->assertOk()
            ->assertJsonPath('data.0.paid', '0.00')
            ->assertJsonPath('data.0.balance', '20.00');
    }

    public function test_refuse_de_consulter_les_charges_d_un_eleve_d_un_autre_etablissement(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('finance.view', $establishment);
        $otherStudent = Student::factory()->create(['establishment_id' => $otherEstablishment->getKey()]);

        $this->getJson($this->url($establishment, "/students/{$otherStudent->id}/charges"))
            ->assertNotFound();

        $this->assertDatabaseCount('student_fee_charges', 0);
    }

    private function creerClasseCourante(Establishment $establishment): Classroom
    {
        $schoolYear = $establishment->schoolYears()->create([
            'label' => '2026-2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-07-01',
            'is_current' => true,
        ]);
        $node = AcademicStructureNode::query()->create([
            'school_year_id' => $schoolYear->getKey(),
            'kind' => 'niveau',
            'label' => '1re année',
            'position' => 0,
            'is_active' => true,
        ]);

        return $schoolYear->classrooms()->create([
            'establishment_id' => $establishment->getKey(),
            'academic_structure_node_id' => $node->getKey(),
            'name' => '1re A',
            'capacity' => 40,
        ]);
    }

    private function inscrireEleve(Classroom $classroom): Student
    {
        $schoolYear = $classroom->schoolYear;
        $student = Student::factory()->create(['establishment_id' => $classroom->establishment_id]);
        StudentEnrollment::query()->create([
            'establishment_id' => $classroom->establishment_id,
            'student_id' => $student->getKey(),
            'school_year_id' => $schoolYear->getKey(),
            'classroom_id' => $classroom->getKey(),
            'type' => 'inscription',
            'is_current' => true,
            'enrolled_at' => now()->toDateString(),
        ]);

        return $student;
    }

    /** @return array<string, mixed> */
    private function donneesFrais(array $overrides = []): array
    {
        return array_replace([
            'category_label' => 'Frais scolaires',
            'label' => 'Minerval du premier trimestre',
            'amount' => '12.50',
            'currency' => 'USD',
            'period_label' => '1er trimestre',
            'idempotency_key' => (string) Str::uuid(),
        ], $overrides);
    }

    private function creerFrais(Establishment $establishment, array $overrides = []): TestResponse
    {
        return $this->postJson($this->url($establishment, '/fees'), $this->donneesFrais($overrides));
    }

    /** @return array<string, mixed> */
    private function donneesPaiement(Student $student, StudentFeeCharge $charge, array $overrides = []): array
    {
        return array_replace([
            'student_id' => $student->getKey(),
            'charge_id' => $charge->getKey(),
            'amount' => '1.00',
            'currency' => 'USD',
            'channel' => 'especes',
            'idempotency_key' => (string) Str::uuid(),
        ], $overrides);
    }

    private function url(Establishment $establishment, string $path): string
    {
        return "/api/v1/establishments/{$establishment->getKey()}{$path}";
    }
}
