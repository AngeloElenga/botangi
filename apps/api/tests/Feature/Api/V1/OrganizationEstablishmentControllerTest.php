<?php

namespace Tests\Feature\Api\V1;

use App\Models\Establishment;
use App\Models\EstablishmentSubscription;
use App\Models\Organization;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class OrganizationEstablishmentControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([PermissionSeeder::class, RoleSeeder::class, SubscriptionPlanSeeder::class]);
    }

    public function test_le_gestionnaire_consulte_uniquement_les_etablissements_de_son_organisation(): void
    {
        $organization = Organization::factory()->create();
        $otherOrganization = Organization::factory()->create();
        $establishment = $organization->establishments()->create(['name' => 'École Kiese']);
        $otherEstablishment = $otherOrganization->establishments()->create(['name' => 'École voisine']);
        $this->connecterGestionnaire($organization);

        $this->getJson("/api/v1/organizations/{$organization->id}/establishments")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonFragment(['id' => (string) $establishment->id, 'code' => $establishment->code])
            ->assertJsonMissing(['id' => (string) $otherEstablishment->id]);
    }

    public function test_le_gestionnaire_cree_un_etablissement_avec_un_code_et_un_essai_generes_par_botangi(): void
    {
        $organization = Organization::factory()->create();
        $this->connecterGestionnaire($organization);

        $response = $this->postJson("/api/v1/organizations/{$organization->id}/establishments", [
            'name' => 'École Kiese',
            'code' => 'CODE-CHOISI-PAR-LE-CLIENT',
            'matricule_prefix' => 'XYZ',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'École Kiese')
            ->assertJsonPath('data.code', 'EKI-000001')
            ->assertJsonPath('data.matricule_prefix', 'EKI');

        $establishment = Establishment::query()->firstOrFail();
        $this->assertSame('EKI-000001', $establishment->code);
        $this->assertDatabaseHas('establishment_subscriptions', [
            'establishment_id' => $establishment->id,
            'status' => 'trialing',
            'trial_days' => 14,
        ]);
        $this->assertTrue(EstablishmentSubscription::query()->firstOrFail()->trial_ends_at->isFuture());
    }

    public function test_un_administrateur_botangi_ne_peut_pas_creer_un_etablissement_dans_une_organisation(): void
    {
        $organization = Organization::factory()->create();
        $administrator = User::factory()->create(['is_active' => true]);
        $role = Role::factory()->create(['scope' => Role::SCOPE_PLATFORM]);
        $role->permissions()->attach(Permission::query()->where('code', 'org.schools.manage')->firstOrFail());
        $administrator->platformRoles()->attach($role, [
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($administrator, 'sanctum');

        $this->postJson("/api/v1/organizations/{$organization->id}/establishments", [
            'name' => 'École interdite',
        ])->assertForbidden();

        $this->assertDatabaseCount('establishments', 0);
    }

    private function connecterGestionnaire(Organization $organization): User
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('code', 'organization.manager')->firstOrFail();
        $user->organizationRoles()->attach($role, [
            'organization_id' => $organization->getKey(),
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($user, 'sanctum');

        return $user;
    }
}
