<?php

namespace Tests\Feature;

use App\Actions\ApplySchoolFeesToEnrollmentAction;
use App\Models\AcademicStructureNode;
use App\Models\Cashbox;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolFee;
use App\Models\SchoolYear;
use App\Models\Student;
use App\Models\StudentEnrollment;
use App\Models\StudentFeeCharge;
use App\Models\StudentFeeChargeAdjustment;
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
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.view'], $establishment);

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

    public function test_retourne_une_ligne_par_eleve_avec_les_deux_devises_separees(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $firstStudent = $this->inscrireEleve($classroom);
        $secondStudent = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.view'], $establishment);
        $this->creerFrais($establishment, ['amount' => '100.00', 'currency' => 'USD'])->assertCreated();
        $this->creerFrais($establishment, ['amount' => '25000.00', 'currency' => 'CDF'])->assertCreated();

        $response = $this->getJson($this->url($establishment, '/balances'))
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.amounts.USD.due', '100.00')
            ->assertJsonPath('data.0.amounts.CDF.due', '25000.00');

        $this->assertEqualsCanonicalizing(
            [(string) $firstStudent->getKey(), (string) $secondStudent->getKey()],
            array_column($response->json('data'), 'student_id'),
        );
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

    public function test_charge_les_categories_standard_et_cree_une_categorie_personnalisee(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerClasseCourante($establishment);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.view', 'finance.manage'], $establishment);

        $this->getJson($this->url($establishment, '/fee-categories'))
            ->assertOk()
            ->assertJsonCount(8, 'data')
            ->assertJsonPath('data.0.code', 'inscription');

        $this->postJson($this->url($establishment, '/fee-categories'), [
            'name' => 'Frais de laboratoire spécialisé',
            'code' => 'laboratoire_specialise',
            'reference_currency' => 'CDF',
            'is_required' => true,
            'display_order' => 90,
        ])
            ->assertCreated()
            ->assertJsonPath('data.code', 'laboratoire_specialise')
            ->assertJsonPath('data.reference_currency', 'CDF')
            ->assertJsonPath('data.is_required', true);

        $this->assertDatabaseCount('fee_categories', 9);
    }

    public function test_cree_un_frais_annuel_avec_une_categorie_existante_sans_libelle_legacy(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerClasseCourante($establishment);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.view', 'finance.manage'], $establishment);

        $categories = $this->getJson($this->url($establishment, '/fee-categories'))
            ->assertOk()
            ->json('data');
        $minerval = collect($categories)->firstWhere('code', 'minerval');

        $this->postJson($this->url($establishment, '/fees'), [
            'category_id' => $minerval['id'],
            'label' => 'Minerval 2026-2027',
            'amount' => '120.00',
            'currency' => 'USD',
            'frequency' => 'annuel',
            'targets' => [['type' => 'all', 'id' => null]],
            'due_dates' => ['2026-10-01'],
            'idempotency_key' => (string) Str::uuid(),
        ])
            ->assertCreated()
            ->assertJsonPath('data.category_id', $minerval['id'])
            ->assertJsonPath('data.category_label', 'Minerval')
            ->assertJsonPath('data.frequency', 'annuel')
            ->assertJsonPath('data.installments.0.label', 'Annuel');
    }

    public function test_repartit_un_frais_trimestriel_au_centime_pres(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.view'], $establishment);

        $response = $this->creerFrais($establishment, [
            'category_label' => 'Minerval',
            'frequency' => 'trimestriel',
            'amount' => '100.00',
            'targets' => [['type' => 'all', 'id' => null]],
        ])
            ->assertCreated()
            ->assertJsonPath('data.frequency', 'trimestriel')
            ->assertJsonPath('data.installments.0.label', 'T1')
            ->assertJsonPath('data.installments.0.amount', '33.34')
            ->assertJsonPath('data.installments.1.amount', '33.33')
            ->assertJsonPath('data.installments.2.amount', '33.33');

        $this->assertSame($student->getKey(), (int) $establishment->studentFeeCharges()->firstOrFail()->student_id);
        $this->assertSame(3, $establishment->studentFeeCharges()->count());
        $this->assertSame(10000, $establishment->studentFeeCharges()->get()->sum(fn (StudentFeeCharge $charge): int => (int) round((float) $charge->amount * 100)));
        $this->assertSame(3, count($response->json('data.installments')));

        $this->getJson($this->url($establishment, "/students/{$student->getKey()}/charges"))
            ->assertOk()
            ->assertJsonPath('data.0.installment_label', 'T1')
            ->assertJsonPath('data.0.installment_id', $response->json('data.installments.0.id'));
    }

    public function test_limite_un_frais_au_cycle_choisi_et_aux_inscriptions_futures_de_ce_cycle(): void
    {
        $establishment = Establishment::factory()->create();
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
            'position' => 1,
            'is_active' => true,
        ]);
        $primaryClass = $this->ajouterClasse($schoolYear, '1re Primaire', $cycle->getKey());
        $secondaryCycle = AcademicStructureNode::query()->create([
            'school_year_id' => $schoolYear->getKey(),
            'kind' => 'cycle',
            'label' => 'Humanités',
            'position' => 2,
            'is_active' => true,
        ]);
        $secondaryClass = $this->ajouterClasse($schoolYear, '1re H Sciences', $secondaryCycle->getKey());
        $primaryStudent = $this->inscrireEleve($primaryClass);
        $secondaryStudent = $this->inscrireEleve($secondaryClass);
        $this->connecterGestionnaireEtablissementAvec('finance.manage', $establishment);

        $fee = $this->creerFrais($establishment, [
            'category_label' => 'Minerval',
            'amount' => '60.00',
            'frequency' => 'semestriel',
            'targets' => [['type' => 'cycle', 'id' => $cycle->getKey()]],
        ])
            ->assertCreated()
            ->assertJsonCount(2, 'data.installments')
            ->json('data');

        $this->assertDatabaseCount('student_fee_charges', 2);
        $this->assertDatabaseHas('student_fee_charges', [
            'school_fee_id' => $fee['id'],
            'student_id' => $primaryStudent->getKey(),
            'amount' => '30.00',
        ]);
        $this->assertDatabaseMissing('student_fee_charges', [
            'school_fee_id' => $fee['id'],
            'student_id' => $secondaryStudent->getKey(),
        ]);

        $futureStudent = Student::factory()->create(['establishment_id' => $establishment->getKey()]);
        $futureEnrollment = StudentEnrollment::query()->create([
            'establishment_id' => $establishment->getKey(),
            'student_id' => $futureStudent->getKey(),
            'school_year_id' => $schoolYear->getKey(),
            'classroom_id' => $primaryClass->getKey(),
            'type' => 'inscription',
            'is_current' => true,
            'enrolled_at' => now()->toDateString(),
        ]);
        app(ApplySchoolFeesToEnrollmentAction::class)->handle($schoolYear, $futureEnrollment);

        $this->assertDatabaseCount('student_fee_charges', 4);
        $this->assertDatabaseHas('student_fee_charges', [
            'school_fee_id' => $fee['id'],
            'student_id' => $futureStudent->getKey(),
            'amount' => '30.00',
        ]);
    }

    public function test_le_tarif_de_portee_plus_precise_supplante_le_cycle_sans_effacer_la_charge_historique(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = $establishment->schoolYears()->create([
            'label' => '2026-2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-07-01',
            'is_current' => true,
        ]);
        $cycle = AcademicStructureNode::query()->create([
            'school_year_id' => $schoolYear->getKey(),
            'kind' => 'cycle',
            'label' => 'Humanités techniques',
            'position' => 1,
            'is_active' => true,
        ]);
        $filiere = AcademicStructureNode::query()->create([
            'school_year_id' => $schoolYear->getKey(),
            'parent_id' => $cycle->getKey(),
            'kind' => 'filiere',
            'label' => 'Sciences infirmières',
            'position' => 1,
            'is_active' => true,
        ]);
        $classroom = $this->ajouterClasse($schoolYear, '1re A2 Infirmière', $filiere->getKey());
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.view', 'finance.collect'], $establishment);

        $cycleFee = $this->creerFrais($establishment, [
            'category_label' => 'Minerval',
            'amount' => '100.00',
            'targets' => [['type' => 'cycle', 'id' => $cycle->getKey()]],
        ])->assertCreated()->json('data');
        $oldCharge = $establishment->studentFeeCharges()->where('school_fee_id', $cycleFee['id'])->firstOrFail();

        $filiereFee = $this->creerFrais($establishment, [
            'category_label' => 'Minerval',
            'amount' => '150.00',
            'targets' => [['type' => 'filiere', 'id' => $filiere->getKey()]],
        ])->assertCreated()->json('data');

        $this->assertDatabaseCount('student_fee_charges', 2);
        $this->assertDatabaseHas('student_fee_charges', [
            'id' => $oldCharge->getKey(),
            'school_fee_id' => $cycleFee['id'],
        ]);
        $this->assertNotNull($oldCharge->fresh()->superseded_at);
        $this->assertDatabaseHas('student_fee_charges', [
            'school_fee_id' => $filiereFee['id'],
            'student_id' => $student->getKey(),
            'amount' => '150.00',
            'superseded_at' => null,
        ]);

        $otherCategory = $this->creerFrais($establishment, [
            'category_label' => 'Frais d’inscription',
            'amount' => '20.00',
            'targets' => [['type' => 'class', 'id' => $classroom->getKey()]],
        ])
            ->assertCreated()
            ->assertJsonPath('data.targets.0.label', '1re A2 Infirmière')
            ->json('data');

        $this->assertDatabaseHas('student_fee_charges', [
            'school_fee_id' => $otherCategory['id'],
            'student_id' => $student->getKey(),
            'amount' => '20.00',
            'superseded_at' => null,
        ]);
        $this->getJson($this->url($establishment, "/students/{$student->getKey()}/charges"))
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.due', '150.00');

        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($student, $oldCharge, ['amount' => '1.00']))
            ->assertNotFound();
    }

    public function test_refuse_de_supplanter_un_tarif_dont_une_charge_a_deja_un_paiement(): void
    {
        $establishment = Establishment::factory()->create();
        $schoolYear = $establishment->schoolYears()->create([
            'label' => '2026-2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-07-01',
            'is_current' => true,
        ]);
        $cycle = AcademicStructureNode::query()->create([
            'school_year_id' => $schoolYear->getKey(),
            'kind' => 'cycle',
            'label' => 'Humanités techniques',
            'position' => 1,
            'is_active' => true,
        ]);
        $filiere = AcademicStructureNode::query()->create([
            'school_year_id' => $schoolYear->getKey(),
            'parent_id' => $cycle->getKey(),
            'kind' => 'filiere',
            'label' => 'Sciences infirmières',
            'position' => 1,
            'is_active' => true,
        ]);
        $classroom = $this->ajouterClasse($schoolYear, '1re A2 Infirmière', $filiere->getKey());
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect'], $establishment);
        $cycleFee = $this->creerFrais($establishment, [
            'category_label' => 'Minerval',
            'amount' => '100.00',
            'targets' => [['type' => 'cycle', 'id' => $cycle->getKey()]],
        ])->assertCreated()->json('data');
        $charge = $establishment->studentFeeCharges()->where('school_fee_id', $cycleFee['id'])->firstOrFail();

        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($student, $charge, ['amount' => '1.00']))
            ->assertCreated();

        $this->creerFrais($establishment, [
            'category_label' => 'Minerval',
            'amount' => '150.00',
            'targets' => [['type' => 'filiere', 'id' => $filiere->getKey()]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['targets']);

        $this->assertDatabaseCount('school_fees', 1);
        $this->assertDatabaseHas('student_fee_charges', [
            'id' => $charge->getKey(),
            'superseded_at' => null,
        ]);
        $this->assertDatabaseCount('student_fee_payments', 1);
    }

    public function test_journalise_une_reduction_et_son_annulation_par_ecriture_inverse(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $user = $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect', 'finance.view'], $establishment);
        $this->creerFrais($establishment, ['amount' => '100.00'])->assertCreated();
        $charge = $establishment->studentFeeCharges()->firstOrFail();

        $discount = $this->postJson($this->url($establishment, "/charges/{$charge->getKey()}/discounts"), [
            'amount' => '20.00',
            'reason' => 'Aide accordée par la direction',
        ])
            ->assertCreated()
            ->assertJsonPath('data.type', 'reduction')
            ->assertJsonPath('data.amount', '20.00')
            ->assertJsonPath('data.author_id', (string) $user->getKey())
            ->json('data');

        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($student, $charge, ['amount' => '70.00']))
            ->assertCreated();

        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($student, $charge, ['amount' => '11.00']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['amount']);

        $this->postJson($this->url($establishment, "/charges/{$charge->getKey()}/discounts"), [
            'amount' => '11.00',
            'reason' => 'Deuxième aide',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['amount']);

        $this->getJson($this->url($establishment, "/students/{$student->getKey()}/charges"))
            ->assertOk()
            ->assertJsonPath('data.0.discount_amount', '20.00')
            ->assertJsonPath('data.0.due', '80.00')
            ->assertJsonPath('data.0.paid', '70.00')
            ->assertJsonPath('data.0.remaining', '10.00')
            ->assertJsonPath('data.0.adjustments.0.reason', 'Aide accordée par la direction');

        $this->postJson($this->url($establishment, "/charges/{$charge->getKey()}/discounts/{$discount['id']}/reverse"), [
            'reason' => 'Correction : aide attribuée par erreur',
        ])
            ->assertCreated()
            ->assertJsonPath('data.type', 'annulation')
            ->assertJsonPath('data.amount', '-20.00')
            ->assertJsonPath('data.reversal_of_discount_id', $discount['id']);

        $this->postJson($this->url($establishment, "/charges/{$charge->getKey()}/discounts/{$discount['id']}/reverse"), [
            'reason' => 'Nouvelle tentative d’annulation',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['adjustment']);

        $this->assertDatabaseCount('student_fee_charge_adjustments', 2);
        $this->assertDatabaseHas('student_fee_charge_adjustments', [
            'id' => $discount['id'],
            'entry_type' => 'reduction',
            'amount' => '20.00',
            'reason' => 'Aide accordée par la direction',
        ]);
        $this->getJson($this->url($establishment, "/students/{$student->getKey()}/charges"))
            ->assertOk()
            ->assertJsonPath('data.0.discount_amount', '0.00')
            ->assertJsonPath('data.0.due', '100.00')
            ->assertJsonPath('data.0.paid', '70.00')
            ->assertJsonPath('data.0.remaining', '30.00')
            ->assertJsonPath('data.0.adjustments.0.is_reversed', true)
            ->assertJsonPath('data.0.adjustments.1.amount', '-20.00');

        $this->expectException(\LogicException::class);
        StudentFeeChargeAdjustment::query()->findOrFail($discount['id'])->delete();
    }

    public function test_refuse_une_date_decheance_en_dehors_de_lannee_scolaire_active(): void
    {
        $establishment = Establishment::factory()->create();
        $this->creerClasseCourante($establishment);
        $this->connecterGestionnaireEtablissementAvec('finance.manage', $establishment);

        $this->creerFrais($establishment, ['due_dates' => ['2027-08-01']])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['due_dates']);

        $this->assertDatabaseCount('school_fees', 0);
    }

    public function test_exonere_un_frais_impaye_par_ecriture_tracee_et_refuse_un_frais_deja_paye(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect', 'finance.view'], $establishment);
        $this->creerFrais($establishment, ['amount' => '100.00'])->assertCreated();
        $charge = $establishment->studentFeeCharges()->where('student_id', $student->getKey())->firstOrFail();

        $this->postJson($this->url($establishment, "/charges/{$charge->getKey()}/remove"), [
            'reason' => 'Frais technique attribué par erreur',
        ])
            ->assertCreated()
            ->assertJsonPath('data.type', 'exoneration')
            ->assertJsonPath('data.amount', '100.00');

        $this->getJson($this->url($establishment, "/students/{$student->getKey()}/charges"))
            ->assertOk()
            ->assertJsonPath('data.0.due', '0.00')
            ->assertJsonPath('data.0.remaining', '0.00')
            ->assertJsonPath('data.0.adjustments.0.type', 'exoneration');

        $paidStudent = $this->inscrireEleve($classroom);
        $this->creerFrais($establishment, ['amount' => '30.00'])->assertCreated();
        $paidCharge = $establishment->studentFeeCharges()->where('student_id', $paidStudent->getKey())->firstOrFail();
        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($paidStudent, $paidCharge, ['amount' => '5.00']))->assertCreated();

        $this->postJson($this->url($establishment, "/charges/{$paidCharge->getKey()}/remove"), [
            'reason' => 'Tentative de retrait après paiement',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['charge']);
    }

    public function test_filtre_lhistorique_des_paiements_par_eleve(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $firstStudent = $this->inscrireEleve($classroom);
        $secondStudent = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect', 'finance.view'], $establishment);
        $this->creerFrais($establishment, ['amount' => '100.00'])->assertCreated();
        $firstCharge = $establishment->studentFeeCharges()->where('student_id', $firstStudent->getKey())->firstOrFail();
        $secondCharge = $establishment->studentFeeCharges()->where('student_id', $secondStudent->getKey())->firstOrFail();
        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($firstStudent, $firstCharge))->assertCreated();
        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($secondStudent, $secondCharge))->assertCreated();

        $this->getJson($this->url($establishment, '/payments?student_id='.$firstStudent->getKey()))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student_id', (string) $firstStudent->getKey());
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
        $this->assertDatabaseCount('cash_movements', 1);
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

    public function test_refuse_un_paiement_dans_une_caisse_fermee(): void
    {
        $establishment = Establishment::factory()->create();
        $classroom = $this->creerClasseCourante($establishment);
        $student = $this->inscrireEleve($classroom);
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.manage', 'finance.collect'], $establishment);
        $this->creerFrais($establishment)->assertCreated();
        $charge = $establishment->studentFeeCharges()->firstOrFail();
        $cashbox = $this->caisseOuverte($establishment, 'especes', 'USD');
        $cashbox->update(['status' => 'fermee', 'closed_at' => now()]);

        $this->postJson($this->url($establishment, '/payments'), $this->donneesPaiement($student, $charge, [
            'cashbox_id' => $cashbox->getKey(),
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['cashbox_id']);

        $this->assertDatabaseCount('student_fee_payments', 0);
        $this->assertDatabaseCount('cash_movements', 0);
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
        $this->assertDatabaseHas('cash_movements', [
            'student_fee_payment_id' => $paymentId,
            'status' => 'annule',
        ]);
        $this->getJson($this->url($establishment, '/balances'))
            ->assertOk()
            ->assertJsonPath('data.0.amounts.USD.paid', '0.00')
            ->assertJsonPath('data.0.amounts.USD.balance', '20.00');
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

    private function ajouterClasse(SchoolYear $schoolYear, string $name, int $parentId): Classroom
    {
        $node = AcademicStructureNode::query()->create([
            'school_year_id' => $schoolYear->getKey(),
            'parent_id' => $parentId,
            'kind' => 'niveau',
            'label' => $name,
            'position' => 0,
            'is_active' => true,
        ]);

        return $schoolYear->classrooms()->create([
            'establishment_id' => $schoolYear->establishment_id,
            'academic_structure_node_id' => $node->getKey(),
            'name' => $name,
            'capacity' => 45,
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
        $channel = (string) ($overrides['channel'] ?? 'especes');
        $currency = (string) ($overrides['currency'] ?? 'USD');

        return array_replace([
            'student_id' => $student->getKey(),
            'charge_id' => $charge->getKey(),
            'amount' => '1.00',
            'currency' => $currency,
            'channel' => $channel,
            'cashbox_id' => $this->caisseOuverte($charge->establishment, $channel, $currency)->getKey(),
            'idempotency_key' => (string) Str::uuid(),
        ], $overrides);
    }

    private function caisseOuverte(Establishment $establishment, string $channel, string $currency): Cashbox
    {
        return $establishment->cashboxes()->firstOrCreate(
            ['name' => ucfirst(str_replace('_', ' ', $channel)).' '.$currency],
            [
                'channel' => $channel,
                'currency' => $currency,
                'status' => 'ouverte',
                'opened_at' => now(),
                'opening_balance' => '0.00',
            ],
        );
    }

    private function url(Establishment $establishment, string $path): string
    {
        return "/api/v1/establishments/{$establishment->getKey()}{$path}";
    }
}
