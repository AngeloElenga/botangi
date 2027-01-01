<?php

namespace Tests\Feature;

use App\Models\AcademicStructureNode;
use App\Models\Cashbox;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\Student;
use App\Models\StudentEnrollment;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class SchoolPaymentReceiptTest extends PlatformApiTestCase
{
    public function test_arrondit_chaque_imputation_convertie_de_la_meme_facon_que_l_interface(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $user = $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect'], $establishment);
        $this->creerFrais($establishment, ['label' => 'Frais A', 'amount' => '1.00'])->assertCreated();
        $this->creerFrais($establishment, ['label' => 'Frais B', 'amount' => '1.00'])->assertCreated();
        $charges = $establishment->studentFeeCharges()->orderBy('id')->get();
        $date = now('Africa/Kinshasa')->toDateString();
        $establishment->exchangeRates()->create([
            'effective_date' => $date,
            'cdf_per_usd' => '2800.490000',
            'recorded_by_user_id' => $user->getKey(),
        ]);

        $this->postJson($this->url($establishment, '/payments'), [
            'student_id' => $student->getKey(),
            'allocations' => [
                ['charge_id' => $charges[0]->getKey(), 'amount_applied' => '0.01'],
                ['charge_id' => $charges[1]->getKey(), 'amount_applied' => '0.01'],
            ],
            'amount' => '56.00',
            'currency' => 'CDF',
            'channel' => 'especes',
            'cashbox_id' => $this->caisseOuverte($establishment, 'especes', 'CDF')->getKey(),
            'idempotency_key' => (string) Str::uuid(),
        ])->assertCreated();
    }

    public function test_un_recu_ventile_un_encaissement_sur_plusieurs_frais_et_s_imprime_en_format_thermique(): void
    {
        $establishment = Establishment::factory()->create(['matricule_prefix' => 'CSB']);
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $user = $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect', 'finance.view'], $establishment);
        $this->creerFrais($establishment, ['label' => 'Minerval', 'amount' => '10.00'])->assertCreated();
        $this->creerFrais($establishment, ['label' => 'Frais de laboratoire', 'amount' => '14000.00', 'currency' => 'CDF'])->assertCreated();
        $charges = $establishment->studentFeeCharges()->orderBy('id')->get();
        $rateDate = now('Africa/Kinshasa')->toDateString();
        $establishment->exchangeRates()->create([
            'effective_date' => $rateDate,
            'cdf_per_usd' => '2800.000000',
            'recorded_by_user_id' => $user->getKey(),
        ]);
        $cashbox = $this->caisseOuverte($establishment, 'especes', 'CDF');
        $input = [
            'student_id' => $student->getKey(),
            'amount' => '21000.00',
            'currency' => 'CDF',
            'channel' => 'especes',
            'cashbox_id' => $cashbox->getKey(),
            'idempotency_key' => (string) Str::uuid(),
            'allocations' => [
                ['charge_id' => $charges[0]->getKey(), 'amount_applied' => '2.50'],
                ['charge_id' => $charges[1]->getKey(), 'amount_applied' => '14000.00'],
            ],
        ];

        $response = $this->postJson($this->url($establishment, '/payments'), $input)
            ->assertCreated()
            ->assertJsonPath('data.receipt_no', 'CSB-R00001')
            ->assertJsonPath('data.amount_received', '21000.00')
            ->assertJsonCount(2, 'data.allocations');

        $paymentId = $response->json('data.id');
        $this->postJson($this->url($establishment, '/payments'), $input)
            ->assertOk()
            ->assertJsonPath('data.id', $paymentId);

        $this->assertDatabaseCount('student_fee_payments', 1);
        $this->assertDatabaseCount('student_fee_payment_allocations', 2);
        $this->assertDatabaseHas('student_fee_payments', [
            'id' => $paymentId,
            'cashbox_id' => $cashbox->getKey(),
            'receipt_sequence' => 1,
        ]);

        $this->getJson($this->url($establishment, "/students/{$student->getKey()}/charges"))
            ->assertOk()
            ->assertJsonPath('data.0.paid', '2.50')
            ->assertJsonPath('data.1.paid', '14000.00');
        $this->getJson($this->url($establishment, '/fees'))
            ->assertOk()
            ->assertJsonPath('data.0.collected', '2.50')
            ->assertJsonPath('data.1.collected', '14000.00');

        $student->update(['last_name' => 'Nom modifié après paiement']);
        $classroom->academicStructureNode()->update(['label' => '2e année']);

        $this->get($this->url($establishment, "/payments/{$paymentId}/receipt"))
            ->assertOk()
            ->assertSee('CSB-R00001')
            ->assertSee('Ngoma')
            ->assertDontSee('Nom modifié après paiement')
            ->assertSee('Minerval')
            ->assertSee('Frais de laboratoire')
            ->assertSee('1re Primaire')
            ->assertSee('@page receipt-thermal { size: auto; margin: 0; }')
            ->assertSee('width: 64mm;')
            ->assertSee('data-document-verification-token=', false);

        $autreEtablissement = Establishment::factory()->create();
        $this->get($this->url($autreEtablissement, "/payments/{$paymentId}/receipt"))
            ->assertForbidden();
    }

    private function creerClasseCourante(Establishment $establishment): Classroom
    {
        $schoolYear = $establishment->schoolYears()->create([
            'label' => '2026-2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-07-01',
            'is_current' => true,
        ]);
        $cycle = AcademicStructureNode::query()->create([
            'school_year_id' => $schoolYear->getKey(),
            'kind' => 'cycle',
            'label' => 'Enseignement primaire',
            'position' => 0,
            'is_active' => true,
        ]);
        $node = AcademicStructureNode::query()->create([
            'school_year_id' => $schoolYear->getKey(),
            'parent_id' => $cycle->getKey(),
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
        $student = Student::factory()->create([
            'establishment_id' => $classroom->establishment_id,
            'last_name' => 'Ngoma',
            'post_name' => 'Kiala',
            'first_name' => 'Aline',
        ]);
        StudentEnrollment::query()->create([
            'establishment_id' => $classroom->establishment_id,
            'student_id' => $student->getKey(),
            'school_year_id' => $classroom->school_year_id,
            'classroom_id' => $classroom->getKey(),
            'type' => 'inscription',
            'is_current' => true,
            'enrolled_at' => now()->toDateString(),
        ]);

        return $student;
    }

    /** @param array<string, mixed> $overrides */
    private function creerFrais(Establishment $establishment, array $overrides = []): TestResponse
    {
        $input = array_replace([
            'category_label' => 'Frais scolaires',
            'label' => 'Minerval',
            'amount' => '10.00',
            'currency' => 'USD',
            'period_label' => 'Année',
            'idempotency_key' => (string) Str::uuid(),
        ], $overrides);

        return $this->postJson($this->url($establishment, '/fees'), $input);
    }

    private function caisseOuverte(Establishment $establishment, string $channel, string $currency): Cashbox
    {
        return $establishment->cashboxes()->create([
            'name' => ucfirst($channel).' '.$currency,
            'channel' => $channel,
            'currency' => $currency,
            'status' => 'ouverte',
            'opened_at' => now(),
            'opening_balance' => '0.00',
        ]);
    }

    private function url(Establishment $establishment, string $path): string
    {
        return "/api/v1/establishments/{$establishment->getKey()}{$path}";
    }
}
