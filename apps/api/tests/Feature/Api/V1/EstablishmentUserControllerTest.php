<?php

namespace Tests\Feature\Api\V1;

use App\Models\Establishment;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Sms\SmsGateway;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class EstablishmentUserControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
    }

    public function test_la_passerelle_sms_fake_journalise_le_message_sans_envoi_reseau(): void
    {
        Log::spy();
        $message = 'BOTANGI : code de test 123456.';

        $result = app(SmsGateway::class)->send('+243812345678', $message);

        $this->assertSame('sent', $result['status']);
        Log::shouldHaveReceived('info')->once()->with('[SMS simulé]', [
            'to' => '+243812345678',
            'message' => $message,
        ]);
    }

    public function test_le_directeur_liste_et_invite_les_agents_de_son_etablissement(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterDirecteur($establishment);
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        Notification::fake();

        $this->getJson("/api/v1/establishments/{$establishment->id}/users")
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->postJson("/api/v1/establishments/{$establishment->id}/users/invitations", [
            'name' => 'Jean Bobele',
            'email' => 'jean.bobele@example.cd',
            'role_id' => $role->id,
        ])
            ->assertCreated()
            ->assertJsonPath('data.memberships.0.scope', 'school')
            ->assertJsonPath('data.memberships.0.scope_id', (string) $establishment->id)
            ->assertJsonPath('data.invitation_pending', true)
            ->assertJsonPath('invitation_sent', true);

        $invited = User::query()->where('email', 'jean.bobele@example.cd')->firstOrFail();
        $this->assertDatabaseHas('user_establishment_roles', [
            'user_id' => $invited->id,
            'establishment_id' => $establishment->id,
            'role_id' => $role->id,
        ]);
        Notification::assertSentTo($invited, ResetPassword::class);
    }

    public function test_le_directeur_peut_renvoyer_un_lien_a_un_agent_dont_la_premiere_connexion_est_en_attente(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterDirecteur($establishment);
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        $invite = User::factory()->create([
            'email' => 'agent.en.attente@example.cd',
            'requires_password_setup' => true,
        ]);
        $invite->establishmentRoles()->attach($role, [
            'establishment_id' => $establishment->id,
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        Notification::fake();

        $this->postJson("/api/v1/establishments/{$establishment->id}/users/{$invite->id}/invitations/resend")
            ->assertOk()
            ->assertJsonPath('invitation_pending', true)
            ->assertJsonPath('invitation_sent', true);

        Notification::assertSentTo($invite, ResetPassword::class);

        $this->postJson("/api/v1/establishments/{$establishment->id}/users/{$invite->id}/invitations/resend")
            ->assertStatus(429);
    }

    public function test_le_code_peut_etre_remis_en_personne_si_le_sms_fake_echoue(): void
    {
        config(['services.sms.driver' => 'fake']);
        $establishment = Establishment::factory()->create();
        $this->connecterDirecteur($establishment);
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();

        $response = $this->postJson("/api/v1/establishments/{$establishment->id}/users/invitations", [
            'name' => 'Agent sans réseau',
            'phone' => '+243812340000',
            'role_id' => $role->id,
        ])
            ->assertCreated()
            ->assertJsonPath('invitation_channel', 'manual')
            ->assertJsonPath('invitation_sent', false)
            ->assertJsonPath('invitation_logged', false);

        $code = $response->json('manual_code');
        $this->assertMatchesRegularExpression('/^\d{6}$/', $code);
        $user = User::query()->where('phone', '+243812340000')->firstOrFail();
        $this->assertDatabaseHas('phone_invitation_codes', [
            'user_id' => $user->getKey(),
            'code_hash' => hash_hmac('sha256', $code, (string) config('app.key')),
        ]);

        $password = 'MotDePasse-Invite-2026';
        $this->postJson('/api/v1/auth/accept-invitation', [
            'phone' => '+243812340000',
            'code' => $code,
            'password' => $password,
            'password_confirmation' => $password,
        ])->assertOk();
    }

    public function test_un_agent_sans_e_mail_peut_accepter_une_invitation_par_code_sms_et_se_connecter(): void
    {
        config(['services.sms.driver' => 'fake']);
        $establishment = Establishment::factory()->create();
        $this->connecterDirecteur($establishment);
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        $sms = new class implements SmsGateway
        {
            /** @var array<int, array{to: string, message: string}> */
            public array $messages = [];

            public function send(string $to, string $message): array
            {
                $this->messages[] = compact('to', 'message');

                return ['id' => 'sms-test-1', 'status' => 'sent', 'error' => null];
            }
        };
        $this->app->instance(SmsGateway::class, $sms);

        $this->postJson("/api/v1/establishments/{$establishment->id}/users/invitations", [
            'name' => 'Agent sans courriel',
            'phone' => '+243 81 234 5678',
            'role_id' => $role->id,
        ])
            ->assertCreated()
            ->assertJsonPath('data.email', null)
            ->assertJsonPath('data.phone', '+243812345678')
            ->assertJsonPath('invitation_channel', 'sms')
            ->assertJsonPath('invitation_sent', false)
            ->assertJsonPath('invitation_logged', true);

        $invited = User::query()->where('phone', '+243812345678')->firstOrFail();
        $this->assertTrue($invited->requires_password_setup);
        $this->assertNotSame('', $sms->messages[0]['message']);
        preg_match('/code d’invitation (\d{6})/', $sms->messages[0]['message'], $matches);
        $code = $matches[1] ?? null;
        $this->assertIsString($code);
        $this->assertDatabaseHas('phone_invitation_codes', [
            'user_id' => $invited->id,
            'phone' => '+243812345678',
        ]);

        $password = 'MotDePasse-Invite-2026';
        $this->postJson('/api/v1/auth/accept-invitation', [
            'phone' => '+243 81 234 5678',
            'code' => $code,
            'password' => $password,
            'password_confirmation' => $password,
        ])->assertOk();

        $this->assertFalse($invited->fresh()->requires_password_setup);
        $this->assertNotNull($invited->fresh()->phone_verified_at);
        $this->assertDatabaseMissing('phone_invitation_codes', ['user_id' => $invited->id]);

        $this->withHeader('Origin', 'http://localhost:3000')->postJson('/api/v1/auth/login', [
            'email' => '+243 81 234 5678',
            'password' => $password,
        ])->assertNoContent();
    }

    public function test_refuse_de_renvoyer_un_lien_apres_la_premiere_connexion(): void
    {
        $establishment = Establishment::factory()->create();
        $this->connecterDirecteur($establishment);
        $role = Role::query()->where('code', 'establishment.secretary')->firstOrFail();
        $user = User::factory()->create(['requires_password_setup' => false]);
        $user->establishmentRoles()->attach($role, [
            'establishment_id' => $establishment->id,
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);

        $this->postJson("/api/v1/establishments/{$establishment->id}/users/{$user->id}/invitations/resend")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['invitation']);
    }

    public function test_un_administrateur_botangi_ne_peut_pas_inviter_dans_un_etablissement(): void
    {
        $establishment = Establishment::factory()->create();
        $administrator = User::factory()->create(['is_active' => true]);
        $role = Role::factory()->create(['scope' => Role::SCOPE_PLATFORM]);
        $role->permissions()->attach(Permission::query()->where('code', 'settings.manage')->firstOrFail());
        $administrator->platformRoles()->attach($role, [
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($administrator, 'sanctum');
        $secretary = Role::query()->where('code', 'establishment.secretary')->firstOrFail();

        $this->postJson("/api/v1/establishments/{$establishment->id}/users/invitations", [
            'name' => 'Agent scolaire',
            'email' => 'agent.scolaire@example.cd',
            'role_id' => $secretary->id,
        ])->assertForbidden();

        $this->assertDatabaseMissing('users', ['email' => 'agent.scolaire@example.cd']);
    }

    private function connecterDirecteur(Establishment $establishment): User
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('code', 'establishment.director')->firstOrFail();
        $user->establishmentRoles()->attach($role, [
            'establishment_id' => $establishment->getKey(),
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);
        $this->actingAs($user, 'sanctum');

        return $user;
    }
}
