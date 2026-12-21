<?php

namespace Tests\Feature;

use App\Models\Cashbox;
use App\Models\Establishment;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentCashControllerTest extends PlatformApiTestCase
{
    public function test_le_gestionnaire_cree_ouvre_et_cloture_une_caisse_avec_trace_de_l_ecart(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['cash.view', 'cash.manage'], $establishment);

        $created = $this->postJson($this->url($establishment, '/cashboxes'), [
            'name' => 'Caisse principale',
            'channel' => 'especes',
            'currency' => 'CDF',
            'opening_balance' => '12500.00',
        ])
            ->assertCreated()
            ->assertJsonPath('data.currency', 'CDF')
            ->assertJsonPath('data.status', 'fermee')
            ->assertJsonPath('data.balance', '12500.00');
        $cashboxId = $created->json('data.id');

        $this->postJson($this->url($establishment, "/cashboxes/{$cashboxId}/open"))->assertNoContent();
        $this->getJson($this->url($establishment, '/cashboxes'))
            ->assertOk()
            ->assertJsonPath('data.0.status', 'ouverte')
            ->assertJsonPath('data.0.balance', '12500.00');

        $this->postJson($this->url($establishment, "/cashboxes/{$cashboxId}/close"), [
            'counted' => '12000.00',
            'note' => 'Écart après comptage',
        ])
            ->assertOk()
            ->assertJsonPath('data.difference', '-500.00');

        $this->assertDatabaseHas('cashboxes', [
            'id' => $cashboxId,
            'status' => 'fermee',
            'last_counted_balance' => '12000.00',
        ]);
        $this->assertDatabaseHas('cash_movements', [
            'cashbox_id' => $cashboxId,
            'direction' => 'sortie',
            'amount' => '500.00',
            'source' => 'ajustement',
        ]);
    }

    public function test_exige_une_observation_pour_un_ecart_de_cloture(): void
    {
        $establishment = Establishment::factory()->create();
        $cashbox = $this->caisseOuverte($establishment);
        $this->connecterGestionnaireEtablissementAvec('cash.manage', $establishment);

        $this->postJson($this->url($establishment, "/cashboxes/{$cashbox->getKey()}/close"), [
            'counted' => '25.00',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['note']);

        $this->assertDatabaseHas('cashboxes', [
            'id' => $cashbox->getKey(),
            'status' => 'ouverte',
        ]);
    }

    public function test_un_etablissement_ne_peut_pas_consulter_les_caisses_d_un_autre(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $otherCashbox = $this->caisseOuverte($otherEstablishment);
        $this->connecterGestionnaireEtablissementAvec('cash.view', $establishment);

        $this->getJson($this->url($establishment, '/cashboxes'))
            ->assertOk()
            ->assertJsonCount(0, 'data');
        $this->getJson($this->url($establishment, '/cash-movements?cashbox_id='.$otherCashbox->getKey()))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['cashbox_id']);
    }

    public function test_refuse_de_creer_une_caisse_sans_permission(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('cash.view', $establishment);

        $this->postJson($this->url($establishment, '/cashboxes'), [
            'name' => 'Caisse non autorisée',
            'channel' => 'especes',
            'currency' => 'USD',
        ])->assertForbidden();

        $this->assertDatabaseCount('cashboxes', 0);
    }

    private function caisseOuverte(Establishment $establishment): Cashbox
    {
        return $establishment->cashboxes()->create([
            'name' => 'Caisse USD espèces',
            'channel' => 'especes',
            'currency' => 'USD',
            'status' => 'ouverte',
            'opening_balance' => '0.00',
            'opened_at' => now(),
        ]);
    }

    private function url(Establishment $establishment, string $path): string
    {
        return "/api/v1/establishments/{$establishment->getKey()}{$path}";
    }
}
