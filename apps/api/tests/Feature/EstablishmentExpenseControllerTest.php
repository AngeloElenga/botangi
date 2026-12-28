<?php

namespace Tests\Feature;

use App\Models\Cashbox;
use App\Models\Establishment;
use App\Models\EstablishmentExchangeRate;
use App\Models\Expense;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentExpenseControllerTest extends PlatformApiTestCase
{
    public function test_cree_et_liste_une_depense_avec_rubrique_et_budget_dans_deux_devises(): void
    {
        $establishment = Establishment::factory()->create();
        $this->assertDatabaseCount('expense_categories', 8);
        $this->connecterGestionnaireEtablissementAvecPermissions(['expenses.view', 'expenses.create', 'settings.manage'], $establishment);

        $categories = $this->getJson($this->url($establishment, '/expense-categories'))
            ->assertOk()
            ->assertJsonCount(8, 'data')
            ->json('data');
        $categoryId = collect($categories)->firstWhere('code', 'fournitures')['id'];

        $this->patchJson($this->url($establishment, "/expense-categories/{$categoryId}"), [
            'monthly_budget_usd' => '500.00',
            'monthly_budget_cdf' => '1400000.00',
        ])->assertOk()
            ->assertJsonPath('data.monthly_budget_usd', '500.00')
            ->assertJsonPath('data.monthly_budget_cdf', '1400000.00');

        $created = $this->postJson($this->url($establishment, '/expenses'), [
            'category_id' => $categoryId,
            'description' => 'Réparation de la pompe',
            'beneficiary' => 'Atelier Kasa',
            'amount' => '25000.00',
            'currency' => 'CDF',
            'date' => '2026-12-23',
            'submit' => true,
        ])->assertCreated()
            ->assertJsonPath('data.currency', 'CDF')
            ->assertJsonPath('data.status', 'en_attente')
            ->assertJsonPath('data.category_label', 'Fournitures et matériel');

        $expenseId = $created->json('data.id');
        $this->getJson($this->url($establishment, '/expenses'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $expenseId)
            ->assertJsonPath('data.0.amount', '25000.00');

        $this->assertDatabaseHas('expenses', [
            'id' => $expenseId,
            'establishment_id' => $establishment->getKey(),
            'status' => 'en_attente',
            'currency' => 'CDF',
        ]);
        $this->assertDatabaseHas('expense_events', [
            'expense_id' => $expenseId,
            'action' => 'Dépense créée et soumise',
        ]);
    }

    public function test_paie_partiellement_en_devise_croisee_et_ne_double_pas_un_rejeu(): void
    {
        $this->travelTo(now('Africa/Kinshasa')->setTime(12, 0));
        $establishment = Establishment::factory()->create(['timezone' => 'Africa/Kinshasa']);
        $this->connecterGestionnaireEtablissementAvecPermissions(['expenses.view', 'expenses.create', 'expenses.approve', 'expenses.pay', 'cash.view'], $establishment);
        $categoryId = $this->categoryId($establishment);
        $expenseId = $this->createExpense($establishment, $categoryId, '100.00', 'USD', true);
        $this->postJson($this->url($establishment, "/expenses/{$expenseId}/approve"))->assertOk();

        $cashbox = Cashbox::factory()->ouverte()->create([
            'establishment_id' => $establishment->getKey(),
            'currency' => 'CDF',
            'opening_balance' => '100000.00',
        ]);
        $rate = EstablishmentExchangeRate::query()->create([
            'establishment_id' => $establishment->getKey(),
            'effective_date' => now('Africa/Kinshasa')->toDateString(),
            'cdf_per_usd' => '2800.000000',
        ]);
        $key = (string) Str::uuid();
        $payload = ['amount' => '28000.00', 'cashbox_id' => $cashbox->getKey(), 'idempotency_key' => $key];

        $this->postJson($this->url($establishment, "/expenses/{$expenseId}/pay"), $payload)
            ->assertCreated()
            ->assertJsonPath('data.paid_amount', '10.00')
            ->assertJsonPath('data.status', 'partiellement_payee');

        $this->postJson($this->url($establishment, "/expenses/{$expenseId}/pay"), $payload)
            ->assertOk()
            ->assertJsonPath('data.paid_amount', '10.00');

        $this->assertDatabaseCount('expense_payments', 1);
        $this->assertDatabaseHas('expense_payments', [
            'expense_id' => $expenseId,
            'cashbox_id' => $cashbox->getKey(),
            'amount_received' => '28000.00',
            'currency_received' => 'CDF',
            'amount_applied' => '10.00',
            'currency_applied' => 'USD',
            'exchange_rate' => $rate->cdf_per_usd,
            'exchange_rate_scope' => 'etablissement',
        ]);
        $this->assertDatabaseHas('cash_movements', [
            'cashbox_id' => $cashbox->getKey(),
            'expense_payment_id' => 1,
            'direction' => 'sortie',
            'amount' => '28000.00',
            'status' => 'valide',
        ]);
    }

    public function test_refuse_un_paiement_croise_sans_taux_et_un_decaissement_superieur_au_solde(): void
    {
        $this->travelTo(now('Africa/Kinshasa')->setTime(12, 0));
        $establishment = Establishment::factory()->create(['timezone' => 'Africa/Kinshasa']);
        $this->connecterGestionnaireEtablissementAvecPermissions(['expenses.view', 'expenses.create', 'expenses.approve', 'expenses.pay'], $establishment);
        $expenseId = $this->createExpense($establishment, $this->categoryId($establishment), '20.00', 'USD', true);
        $this->postJson($this->url($establishment, "/expenses/{$expenseId}/approve"))->assertOk();
        $cashbox = Cashbox::factory()->ouverte()->create([
            'establishment_id' => $establishment->getKey(),
            'currency' => 'CDF',
            'opening_balance' => '100.00',
        ]);

        $this->postJson($this->url($establishment, "/expenses/{$expenseId}/pay"), [
            'amount' => '100.00',
            'cashbox_id' => $cashbox->getKey(),
            'idempotency_key' => (string) Str::uuid(),
        ])->assertUnprocessable()->assertJsonValidationErrors(['currency']);

        EstablishmentExchangeRate::query()->create([
            'establishment_id' => $establishment->getKey(),
            'effective_date' => now('Africa/Kinshasa')->toDateString(),
            'cdf_per_usd' => '2800.000000',
        ]);
        $this->postJson($this->url($establishment, "/expenses/{$expenseId}/pay"), [
            'amount' => '28000.00',
            'cashbox_id' => $cashbox->getKey(),
            'idempotency_key' => (string) Str::uuid(),
        ])->assertUnprocessable()->assertJsonValidationErrors(['amount']);

        $this->assertDatabaseCount('expense_payments', 0);
        $this->assertDatabaseCount('cash_movements', 0);
    }

    public function test_modifie_une_depense_approuvee_et_exige_une_nouvelle_approbation(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['expenses.view', 'expenses.create', 'expenses.approve'], $establishment);
        $categoryId = $this->categoryId($establishment);
        $expenseId = $this->createExpense($establishment, $categoryId, '50.00', 'USD', true);
        $this->postJson($this->url($establishment, "/expenses/{$expenseId}/approve"))->assertOk();

        $this->patchJson($this->url($establishment, "/expenses/{$expenseId}"), [
            'category_id' => $categoryId,
            'description' => 'Reparation urgente du materiel',
            'beneficiary' => 'Atelier local',
            'amount' => '65.00',
            'currency' => 'USD',
            'date' => '2026-12-24',
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'en_attente')
            ->assertJsonPath('data.amount', '65.00')
            ->assertJsonPath('data.description', 'Reparation urgente du materiel');

        $this->assertDatabaseHas('expenses', [
            'id' => $expenseId,
            'status' => 'en_attente',
            'amount' => '65.00',
            'approved_at' => null,
            'approved_by_user_id' => null,
        ]);
        $this->assertDatabaseHas('expense_events', [
            'expense_id' => $expenseId,
            'action' => 'Modification de depense soumise pour approbation',
        ]);
    }

    public function test_refuse_de_modifier_une_depense_deja_partiellement_payee(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['expenses.view', 'expenses.create'], $establishment);
        $categoryId = $this->categoryId($establishment);
        $expenseId = $this->createExpense($establishment, $categoryId, '50.00', 'USD', false);
        Expense::query()->whereKey($expenseId)->update(['status' => 'partiellement_payee', 'paid_amount' => '10.00']);

        $this->patchJson($this->url($establishment, "/expenses/{$expenseId}"), [
            'category_id' => $categoryId,
            'description' => 'Reparation urgente du materiel',
            'beneficiary' => 'Atelier local',
            'amount' => '65.00',
            'currency' => 'USD',
            'date' => '2026-12-24',
        ])->assertUnprocessable()->assertJsonValidationErrors(['expense']);

        $this->assertDatabaseHas('expenses', ['id' => $expenseId, 'amount' => '50.00', 'paid_amount' => '10.00']);
    }

    public function test_met_a_jour_le_nom_et_les_deux_budgets_d_une_rubrique_existante(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['settings.manage', 'expenses.view'], $establishment);
        $categoryId = $this->categoryId($establishment);

        $this->patchJson($this->url($establishment, "/expense-categories/{$categoryId}"), [
            'name' => 'Materiel pedagogique',
            'monthly_budget_usd' => '250.00',
            'monthly_budget_cdf' => '700000.00',
        ])
            ->assertOk()
            ->assertJsonPath('data.label', 'Materiel pedagogique')
            ->assertJsonPath('data.monthly_budget_usd', '250.00')
            ->assertJsonPath('data.monthly_budget_cdf', '700000.00');

        $this->assertDatabaseHas('expense_categories', [
            'id' => $categoryId,
            'name' => 'Materiel pedagogique',
            'monthly_budget_usd' => '250.00',
            'monthly_budget_cdf' => '700000.00',
        ]);
    }

    public function test_supprime_une_rubrique_des_choix_sans_effacer_les_depenses_existantes(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['expenses.view', 'expenses.create', 'settings.manage'], $establishment);
        $categoryId = $this->categoryId($establishment);
        $expenseId = $this->createExpense($establishment, $categoryId, '25.00', 'USD', false);

        $this->deleteJson($this->url($establishment, "/expense-categories/{$categoryId}"))->assertNoContent();

        $this->assertDatabaseHas('expense_categories', [
            'id' => $categoryId,
            'is_active' => false,
        ]);
        $this->getJson($this->url($establishment, '/expense-categories'))
            ->assertOk()
            ->assertJsonCount(7, 'data')
            ->assertJsonMissing(['id' => (string) $categoryId]);
        $this->getJson($this->url($establishment, '/expenses'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', (string) $expenseId)
            ->assertJsonPath('data.0.category_label', 'Fournitures et matériel');

        $this->postJson($this->url($establishment, '/expenses'), [
            'category_id' => $categoryId,
            'description' => 'Achat après suppression',
            'beneficiary' => 'Fournisseur local',
            'amount' => '10.00',
            'currency' => 'USD',
            'date' => '2026-12-23',
            'submit' => false,
        ])->assertUnprocessable()->assertJsonValidationErrors(['category_id']);
    }

    public function test_isole_les_depenses_et_refuse_une_approbation_sans_droit(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['expenses.view', 'expenses.create'], $establishment);
        $expenseId = $this->createExpense($establishment, $this->categoryId($establishment), '50.00', 'USD', true);

        $this->postJson($this->url($establishment, "/expenses/{$expenseId}/approve"))->assertForbidden();

        $this->connecterGestionnaireEtablissementAvecPermissions(['expenses.view', 'expenses.approve'], $otherEstablishment);
        $this->getJson($this->url($otherEstablishment, '/expenses'))->assertOk()->assertJsonCount(0, 'data');
        $this->postJson($this->url($otherEstablishment, "/expenses/{$expenseId}/approve"))->assertNotFound();
    }

    public function test_stocke_les_justificatifs_dans_un_espace_protege(): void
    {
        Storage::fake('local');
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['expenses.create', 'expenses.view'], $establishment);
        $categoryId = $this->categoryId($establishment);

        $response = $this->post($this->url($establishment, '/expenses'), [
            'category_id' => $categoryId,
            'description' => 'Achat de matériel',
            'beneficiary' => 'Fournisseur local',
            'amount' => '15.00',
            'currency' => 'USD',
            'date' => '2026-12-23',
            'submit' => false,
            'attachment' => UploadedFile::fake()->create('facture.pdf', 100, 'application/pdf'),
        ])->assertCreated();
        $expenseId = $response->json('data.id');
        $attachmentPath = 'expense-attachments/'.$establishment->getKey().'/';
        $storedPath = (string) Expense::query()->findOrFail($expenseId)->attachment_path;

        $this->assertStringStartsWith($attachmentPath, $storedPath);
        Storage::disk('local')->assertExists($storedPath);
        $this->get($response->json('data.attachment_url'))->assertOk();
    }

    private function categoryId(Establishment $establishment): int
    {
        $categories = $this->getJson($this->url($establishment, '/expense-categories'))->assertOk()->json('data');

        return (int) collect($categories)->firstWhere('code', 'fournitures')['id'];
    }

    private function createExpense(Establishment $establishment, int $categoryId, string $amount, string $currency, bool $submit): int
    {
        $response = $this->postJson($this->url($establishment, '/expenses'), [
            'category_id' => $categoryId,
            'description' => 'Réparation du matériel',
            'beneficiary' => 'Atelier local',
            'amount' => $amount,
            'currency' => $currency,
            'date' => '2026-12-23',
            'submit' => $submit,
        ])->assertCreated();

        return (int) $response->json('data.id');
    }

    private function url(Establishment $establishment, string $path): string
    {
        return "/api/v1/establishments/{$establishment->getKey()}{$path}";
    }
}
