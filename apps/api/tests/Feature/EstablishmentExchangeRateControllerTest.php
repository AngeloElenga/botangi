<?php

namespace Tests\Feature;

use App\Models\Establishment;
use App\Models\PlatformExchangeRate;
use Tests\Feature\Api\V1\Platform\PlatformApiTestCase;

class EstablishmentExchangeRateControllerTest extends PlatformApiTestCase
{
    public function test_enregistre_un_taux_par_jour_et_met_a_jour_la_meme_date_sans_doublon(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvecPermissions(['finance.view', 'finance.manage'], $establishment);
        $date = now('Africa/Kinshasa')->toDateString();
        $url = "/api/v1/establishments/{$establishment->id}/exchange-rates";

        $this->postJson($url, [
            'effective_date' => $date,
            'cdf_per_usd' => 2800,
        ])->assertCreated()
            ->assertJsonPath('data.effective_date', $date)
            ->assertJsonPath('data.cdf_per_usd', '2800.000000');

        $this->postJson($url, [
            'effective_date' => $date,
            'cdf_per_usd' => 2850.5,
        ])->assertOk()
            ->assertJsonPath('data.cdf_per_usd', '2850.500000');

        $this->getJson($url)
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.cdf_per_usd', '2850.500000');

        $this->assertDatabaseCount('establishment_exchange_rates', 1);
    }

    public function test_le_taux_est_propre_a_l_etablissement_et_ne_reprend_pas_le_taux_botangi(): void
    {
        $establishment = Establishment::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        PlatformExchangeRate::query()->create([
            'effective_date' => now('Africa/Kinshasa')->toDateString(),
            'cdf_per_usd' => 2000,
        ]);
        $this->connecterGestionnaireEtablissementAvec('finance.view', $establishment);

        $this->getJson("/api/v1/establishments/{$establishment->id}/exchange-rates")
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->getJson("/api/v1/establishments/{$otherEstablishment->id}/exchange-rates")
            ->assertForbidden();

        $this->assertDatabaseCount('establishment_exchange_rates', 0);
    }

    public function test_refuse_un_taux_nul_ou_date_future(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('finance.manage', $establishment);
        $url = "/api/v1/establishments/{$establishment->id}/exchange-rates";

        $this->postJson($url, [
            'effective_date' => now('Africa/Kinshasa')->addDay()->toDateString(),
            'cdf_per_usd' => 2800,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('effective_date');

        $this->postJson($url, [
            'effective_date' => now('Africa/Kinshasa')->toDateString(),
            'cdf_per_usd' => 0,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('cdf_per_usd');

        $this->assertDatabaseCount('establishment_exchange_rates', 0);
    }
}
