<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\Establishment;
use App\Models\Organization;

class PlatformDashboardControllerTest extends PlatformApiTestCase
{
    public function test_expose_les_indicateurs_reels_a_un_role_plateforme_autorise(): void
    {
        $firstOrganization = Organization::factory()->create();
        $secondOrganization = Organization::factory()->create();
        Establishment::factory()->create(['organization_id' => $firstOrganization->id]);
        Establishment::factory()->create(['organization_id' => $firstOrganization->id]);
        Establishment::factory()->create(['organization_id' => $secondOrganization->id]);
        $this->connecterAdministrateurAvec('platform.dashboard');

        $this->getJson('/api/v1/platform/dashboard')
            ->assertOk()
            ->assertJsonPath('data.organizations_count', 2)
            ->assertJsonPath('data.establishments_count', 3)
            ->assertJsonPath('data.active_students_count', 0)
            ->assertJsonPath('data.subscriptions.pending_payment', 0);
    }

    public function test_refuse_un_utilisateur_d_etablissement_sur_le_tableau_plateforme(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterGestionnaireEtablissementAvec('platform.dashboard', $establishment);

        $this->getJson('/api/v1/platform/dashboard')->assertForbidden();
    }
}
