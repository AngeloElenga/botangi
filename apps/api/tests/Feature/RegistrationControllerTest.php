<?php

namespace Tests\Feature;

use App\Models\Establishment;
use App\Models\EstablishmentSubscription;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class RegistrationControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_cree_un_espace_et_ne_demarre_les_quatorze_jours_qu_apres_confirmation(): void
    {
        Notification::fake();
        $this->seed([PermissionSeeder::class, RoleSeeder::class, SubscriptionPlanSeeder::class]);

        $response = $this->postJson('/api/v1/register', [
            'name' => 'Jean Bobele',
            'email' => 'jean@example.cd',
            'phone' => '+243812345678',
            'password' => 'Mot-de-passe-solide-2026',
            'password_confirmation' => 'Mot-de-passe-solide-2026',
            'organization_name' => 'Groupe Bobele',
            'establishment_name' => 'Institut Bobele',
        ]);

        $response->assertCreated()
            ->assertJsonPath('email', 'jean@example.cd');

        $user = User::query()->where('email', 'jean@example.cd')->firstOrFail();
        $subscription = EstablishmentSubscription::query()->firstOrFail();

        $this->assertTrue($user->requires_email_verification);
        $this->assertSame('pending_verification', $subscription->status);
        $this->assertSame('IBO', Establishment::query()->firstOrFail()->matricule_prefix);
        $this->assertMatchesRegularExpression('/^IBO-\d{6,}$/', Establishment::query()->firstOrFail()->code);
        $this->assertDatabaseHas('user_organization_roles', [
            'user_id' => $user->getKey(),
            'role_id' => $user->organizationRoles()->firstOrFail()->getKey(),
        ]);
        Notification::assertSentTo($user, VerifyEmail::class);

        $this->withHeader('Origin', 'http://localhost:3000')->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'Mot-de-passe-solide-2026',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);

        $verificationUrl = URL::temporarySignedRoute(
            'verification.verify',
            now()->addHour(),
            ['id' => $user->getKey(), 'hash' => sha1($user->email)],
        );

        $this->get($verificationUrl)->assertRedirect(config('services.frontend.url').'/login?verified=success');

        $subscription->refresh();
        $this->assertTrue($user->fresh()->hasVerifiedEmail());
        $this->assertFalse($user->fresh()->requires_email_verification);
        $this->assertSame('trialing', $subscription->status);
        $this->assertSame(14, (int) $subscription->trial_starts_at->diffInDays($subscription->trial_ends_at));

        $this->withHeader('Origin', 'http://localhost:3000')->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'Mot-de-passe-solide-2026',
        ])->assertNoContent();
    }
}
