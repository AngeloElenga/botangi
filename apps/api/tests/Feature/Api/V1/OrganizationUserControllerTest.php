<?php

namespace Tests\Feature\Api\V1;

use App\Models\Establishment;
use App\Models\Organization;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class OrganizationUserControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_un_gestionnaire_invite_un_agent_de_son_organisation_et_envoie_un_lien_de_mot_de_passe(): void
    {
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $organization = Organization::factory()->create();
        $establishment = $organization->establishments()->create(['name' => 'École Kiese']);
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        $gestionnaire = $this->connecterGestionnaireOrganisation($organization);
        Notification::fake();

        $this->postJson("/api/v1/organizations/{$organization->id}/users/invitations", [
            'name' => 'Jean Bobele',
            'email' => 'jean.bobele@example.cd',
            'role_id' => $role->id,
            'scope' => Role::SCOPE_ESTABLISHMENT,
            'scope_id' => $establishment->id,
        ])
            ->assertCreated()
            ->assertJsonPath('data.email', 'jean.bobele@example.cd')
            ->assertJsonPath('data.memberships.0.scope', 'school')
            ->assertJsonPath('data.memberships.0.scope_id', (string) $establishment->id)
            ->assertJsonPath('data.invitation_pending', true)
            ->assertJsonPath('invitation_sent', true);

        $user = User::query()->where('email', 'jean.bobele@example.cd')->firstOrFail();
        $this->assertDatabaseHas('user_establishment_roles', [
            'user_id' => $user->id,
            'establishment_id' => $establishment->id,
            'role_id' => $role->id,
            'assigned_by_user_id' => $gestionnaire->id,
            'revoked_at' => null,
        ]);
        Notification::assertSentTo($user, ResetPassword::class);
    }

    public function test_en_mode_journal_le_lien_est_consigne_sans_faire_croire_qu_un_courriel_est_envoye(): void
    {
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $organization = Organization::factory()->create();
        $role = Role::query()->where('code', 'organization.manager')->firstOrFail();
        $this->connecterGestionnaireOrganisation($organization);
        Notification::fake();
        config(['mail.default' => 'log']);

        $this->postJson("/api/v1/organizations/{$organization->id}/users/invitations", [
            'name' => 'Agent de test',
            'email' => 'agent.test@example.cd',
            'role_id' => $role->id,
            'scope' => Role::SCOPE_ORGANIZATION,
            'scope_id' => $organization->id,
        ])
            ->assertCreated()
            ->assertJsonPath('invitation_sent', false)
            ->assertJsonPath('invitation_logged', true)
            ->assertJsonPath('message', 'Compte préparé. Le lien de première connexion est consigné dans le journal local; aucun e-mail n’est envoyé en mode log.');
    }

    public function test_le_gestionnaire_peut_renvoyer_un_lien_a_un_membre_de_son_organisation_en_attente(): void
    {
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $organization = Organization::factory()->create();
        $this->connecterGestionnaireOrganisation($organization);
        $invite = User::factory()->create([
            'email' => 'agent.organisation@example.cd',
            'requires_password_setup' => true,
        ]);
        $role = Role::query()->where('code', 'organization.manager')->firstOrFail();
        $invite->organizationRoles()->attach($role, [
            'organization_id' => $organization->id,
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        Notification::fake();

        $this->postJson("/api/v1/organizations/{$organization->id}/users/{$invite->id}/invitations/resend")
            ->assertOk()
            ->assertJsonPath('invitation_pending', true)
            ->assertJsonPath('invitation_sent', true);

        Notification::assertSentTo($invite, ResetPassword::class);
    }

    public function test_refuse_l_invitation_vers_un_etablissement_d_une_autre_organisation(): void
    {
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $organization = Organization::factory()->create();
        $otherEstablishment = Establishment::factory()->create();
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        $this->connecterGestionnaireOrganisation($organization);

        $this->postJson("/api/v1/organizations/{$organization->id}/users/invitations", [
            'name' => 'Agent externe',
            'email' => 'agent.externe@example.cd',
            'role_id' => $role->id,
            'scope' => Role::SCOPE_ESTABLISHMENT,
            'scope_id' => $otherEstablishment->id,
        ])->assertNotFound();

        $this->assertDatabaseMissing('users', ['email' => 'agent.externe@example.cd']);
    }

    public function test_le_gestionnaire_ne_liste_que_les_agents_de_son_organisation_et_les_roles_scolaires(): void
    {
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        $organization = Organization::factory()->create();
        $establishment = $organization->establishments()->create(['name' => 'École Kiese']);
        $otherEstablishment = Establishment::factory()->create();
        $secretaryRole = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        $this->connecterGestionnaireOrganisation($organization);
        $agent = User::factory()->create(['email' => 'agent.kiese@example.cd']);
        $agent->establishmentRoles()->attach($secretaryRole, [
            'establishment_id' => $establishment->id,
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $agentExterne = User::factory()->create(['email' => 'agent.externe@example.cd']);
        $agentExterne->establishmentRoles()->attach($secretaryRole, [
            'establishment_id' => $otherEstablishment->id,
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);

        $this->getJson("/api/v1/organizations/{$organization->id}/users")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonFragment(['email' => 'agent.kiese@example.cd'])
            ->assertJsonMissing(['email' => 'agent.externe@example.cd']);

        $this->getJson("/api/v1/organizations/{$organization->id}/user-roles")
            ->assertOk()
            ->assertJsonFragment(['code' => 'establishment.secretary', 'scope' => 'school'])
            ->assertJsonMissing(['code' => 'platform.super_admin']);
    }

    public function test_un_administrateur_botangi_ne_peut_pas_inviter_un_agent_dans_une_organisation(): void
    {
        $organization = Organization::factory()->create();
        $establishment = $organization->establishments()->create(['name' => 'École Kiese']);
        $administrateur = User::factory()->create(['is_active' => true]);
        $rolePlateforme = Role::factory()->create(['scope' => Role::SCOPE_PLATFORM]);
        $rolePlateforme->permissions()->attach(Permission::factory()->create([
            'code' => 'org.users.manage',
        ]));
        $administrateur->platformRoles()->attach($rolePlateforme, [
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($administrateur, 'sanctum');
        $role = Role::factory()->create(['scope' => Role::SCOPE_ESTABLISHMENT]);

        $this->postJson("/api/v1/organizations/{$organization->id}/users/invitations", [
            'name' => 'Agent scolaire',
            'email' => 'agent.scolaire@example.cd',
            'role_id' => $role->id,
            'scope' => Role::SCOPE_ESTABLISHMENT,
            'scope_id' => $establishment->id,
        ])->assertForbidden();

        $this->assertDatabaseMissing('users', ['email' => 'agent.scolaire@example.cd']);
    }

    private function connecterGestionnaireOrganisation(Organization $organization): User
    {
        $gestionnaire = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('code', 'organization.manager')->firstOrFail();
        $gestionnaire->organizationRoles()->attach($role, [
            'organization_id' => $organization->getKey(),
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($gestionnaire, 'sanctum');

        return $gestionnaire;
    }
}
