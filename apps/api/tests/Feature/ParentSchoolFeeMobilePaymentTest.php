<?php

namespace Tests\Feature;

use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Derogation;
use App\Models\Establishment;
use App\Models\EstablishmentExchangeRate;
use App\Models\Guardian;
use App\Models\SchoolFee;
use App\Models\SchoolFeeMobilePaymentSetting;
use App\Models\Student;
use App\Models\StudentEnrollment;
use App\Models\StudentFeeCharge;
use App\Models\User;
use App\Services\DocumentVerificationToken;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class ParentSchoolFeeMobilePaymentTest extends PlatformApiTestCase
{
    public function test_le_recu_n_est_cree_qu_apres_confirmation_et_la_confirmation_rejouee_reste_idempotente(): void
    {
        [$establishment, $student, $parent, $enrollment, $charge] = $this->creerInscriptionAvecFrais();
        Derogation::query()->create([
            'establishment_id' => $establishment->getKey(), 'school_year_id' => $enrollment->school_year_id,
            'student_enrollment_id' => $enrollment->getKey(), 'requester_user_id' => $parent->getKey(),
            'request_channel' => 'APP_PARENT', 'subject' => 'GLOBAL', 'reason' => 'Délai temporaire accordé au parent.',
            'status' => 'APPROUVEE', 'approved_expiry_date' => now()->addDays(10)->toDateString(),
        ]);
        $key = (string) Str::uuid();
        $payload = $this->donneesPaiement($charge, $key);

        $this->actingAs($parent, 'sanctum')
            ->postJson('/api/v1/guardian/children/'.$student->getKey().'/mobile-payments', $payload)
            ->assertCreated()
            ->assertJsonPath('data.status', 'EN_ATTENTE_CONFIRMATION')
            ->assertJsonPath('data.receipt_id', null);
        $transactionId = (int) \DB::table('school_fee_mobile_transactions')->value('id');
        $this->postJson('/api/v1/guardian/children/'.$student->getKey().'/mobile-payments', $payload)
            ->assertOk()
            ->assertJsonPath('data.id', (string) $transactionId);
        $this->assertDatabaseCount('student_fee_payments', 0);
        $this->assertDatabaseCount('school_fee_mobile_transactions', 1);

        $confirmed = $this->postJson('/api/v1/guardian/mobile-payments/'.$transactionId.'/simulate', ['outcome' => 'success'])
            ->assertOk()
            ->assertJsonPath('data.status', 'CONFIRMEE')
            ->assertJsonPath('data.receipt_no', 'GSK-R00001');
        $receiptId = $confirmed->json('data.receipt_id');
        $this->postJson('/api/v1/guardian/mobile-payments/'.$transactionId.'/simulate', ['outcome' => 'success'])
            ->assertOk()
            ->assertJsonPath('data.receipt_id', $receiptId);
        $this->get('/api/v1/guardian/mobile-payments/'.$transactionId.'/receipt')
            ->assertOk()
            ->assertSee('GSK-R00001')
            ->assertSee('data-document-verification-token=', false);
        $verificationPath = URL::signedRoute('api.v1.documents.verify', ['type' => 'receipt', 'document' => $receiptId], null, false);
        $this->getJson($verificationPath)
            ->assertOk()
            ->assertJsonPath('data.authentic', true)
            ->assertJsonPath('data.document_type', 'RECU_SCOLAIRE')
            ->assertJsonPath('data.reference', 'GSK-R00001')
            ->assertJsonPath('data.status', 'VALIDE');
        $shortToken = app(DocumentVerificationToken::class)->create('receipt', (int) $receiptId);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/documents/check/'.$shortToken)
            ->assertOk()
            ->assertJsonPath('data.authentic', true)
            ->assertJsonPath('data.reference', 'GSK-R00001');
        $this->getJson('/api/v1/documents/check/'.$shortToken.'x')->assertNotFound();
        $this->getJson('/api/v1/documents/verify/receipt/'.$receiptId)->assertForbidden();

        $this->assertDatabaseCount('student_fee_payments', 1);
        $this->assertDatabaseHas('student_fee_payments', ['id' => $receiptId, 'cashbox_id' => null, 'channel' => 'mobile_money']);
        $this->assertDatabaseHas('derogations', ['status' => 'HONOREE']);
    }

    public function test_un_echec_fakegateway_ne_cree_pas_de_paiement_ni_de_recu(): void
    {
        [, $student, $parent, , $charge] = $this->creerInscriptionAvecFrais();
        $this->actingAs($parent, 'sanctum');
        $started = $this->postJson('/api/v1/guardian/children/'.$student->getKey().'/mobile-payments', $this->donneesPaiement($charge, (string) Str::uuid()))
            ->assertCreated()
            ->json('data');

        $this->postJson('/api/v1/guardian/mobile-payments/'.$started['id'].'/simulate', ['outcome' => 'failure'])
            ->assertOk()
            ->assertJsonPath('data.status', 'ECHOUEE')
            ->assertJsonPath('data.receipt_id', null);

        $this->assertDatabaseCount('student_fee_payments', 0);
        $this->assertDatabaseHas('school_fee_mobile_transactions', ['id' => $started['id'], 'status' => 'ECHOUEE']);
        $this->assertDatabaseCount('subscription_payments', 0);
    }

    public function test_un_paiement_croise_fige_le_taux_de_l_etablissement_dans_le_recu(): void
    {
        [$establishment, $student, $parent, , $charge] = $this->creerInscriptionAvecFrais('CDF', '28000.00');
        EstablishmentExchangeRate::query()->create([
            'establishment_id' => $establishment->getKey(),
            'effective_date' => now('Africa/Kinshasa')->toDateString(),
            'cdf_per_usd' => '2800.000000',
        ]);
        $payload = $this->donneesPaiement($charge, (string) Str::uuid(), 'USD', '14000.00');
        $this->actingAs($parent, 'sanctum');
        $started = $this->postJson('/api/v1/guardian/children/'.$student->getKey().'/mobile-payments', $payload)
            ->assertCreated()
            ->assertJsonPath('data.amount', 5)
            ->assertJsonPath('data.currency', 'USD')
            ->json('data');

        $this->postJson('/api/v1/guardian/mobile-payments/'.$started['id'].'/simulate', ['outcome' => 'success'])->assertOk();
        $this->assertDatabaseHas('student_fee_payments', [
            'establishment_id' => $establishment->getKey(),
            'amount_received' => '5.00',
            'currency_received' => 'USD',
            'amount_applied' => '14000.00',
            'currency_applied' => 'CDF',
            'exchange_rate' => '2800.000000',
        ]);
    }

    public function test_un_parent_ne_peut_pas_initialiser_le_paiement_d_un_enfant_non_associe(): void
    {
        [$establishment, , $parent, , $charge] = $this->creerInscriptionAvecFrais();
        $other = Student::factory()->create(['establishment_id' => $establishment->getKey()]);
        $this->actingAs($parent, 'sanctum')
            ->postJson('/api/v1/guardian/children/'.$other->getKey().'/mobile-payments', $this->donneesPaiement($charge, (string) Str::uuid()))
            ->assertNotFound();
        $this->assertDatabaseCount('school_fee_mobile_transactions', 0);
    }

    public function test_les_identifiants_marchands_sont_chiffres_et_ne_sont_jamais_retournes(): void
    {
        [$establishment] = $this->creerInscriptionAvecFrais();
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.view', 'finance.manage'], $establishment);

        $this->getJson('/api/v1/establishments/'.$establishment->getKey().'/school-fee-mobile/settings')
            ->assertOk()
            ->assertJsonPath('data.settlement_mode', 'COLLECTE_BOTANGI')
            ->assertJsonPath('data.has_merchant_credentials', false);
        $this->putJson('/api/v1/establishments/'.$establishment->getKey().'/school-fee-mobile/settings', [
            'settlement_mode' => 'MARCHAND_ETABLISSEMENT',
            'merchant_credentials' => ['merchant_id' => 'marchand-test', 'api_key' => 'cle-test', 'api_secret' => 'secret-test'],
        ])
            ->assertOk()
            ->assertJsonPath('data.has_merchant_credentials', true)
            ->assertJsonMissingPath('data.merchant_credentials')
            ->assertDontSee('secret-test');

        $stored = SchoolFeeMobilePaymentSetting::query()->firstOrFail();
        $this->assertSame('secret-test', $stored->merchant_credentials['api_secret']);
        $this->assertDatabaseMissing('school_fee_mobile_payment_settings', ['merchant_credentials' => 'secret-test']);
    }

    /** @return array{Establishment, Student, User, StudentEnrollment, StudentFeeCharge} */
    private function creerInscriptionAvecFrais(string $currency = 'USD', string $amount = '100.00'): array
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
        $enrollment = StudentEnrollment::factory()->create([
            'establishment_id' => $establishment->getKey(), 'school_year_id' => $schoolYear->getKey(),
            'classroom_id' => $classroom->getKey(), 'student_id' => $student->getKey(), 'is_current' => true,
        ]);
        $parent = User::factory()->create(['is_active' => true]);
        Guardian::factory()->create(['user_id' => $parent->getKey()])->students()->attach($student, ['relation' => 'mere', 'is_primary' => true]);
        $fee = SchoolFee::factory()->forSchoolYear($schoolYear)->create(['currency' => $currency, 'amount' => $amount]);
        $charge = StudentFeeCharge::factory()->forFeeAndStudent($fee, $student)->create([
            'student_enrollment_id' => $enrollment->getKey(), 'amount' => $amount, 'currency' => $currency,
        ]);

        return [$establishment, $student, $parent, $enrollment, $charge];
    }

    /** @return array<string, mixed> */
    private function donneesPaiement(StudentFeeCharge $charge, string $key, string $currency = 'USD', string $amount = '100.00'): array
    {
        return [
            'operator' => 'ORANGE_MONEY',
            'payer_phone' => '+243812345678',
            'currency' => $currency,
            'idempotency_key' => $key,
            'allocations' => [['charge_id' => $charge->getKey(), 'amount_applied' => $amount]],
        ];
    }
}
