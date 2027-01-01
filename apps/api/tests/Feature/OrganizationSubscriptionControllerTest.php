<?php

namespace Tests\Feature;

use App\Models\Establishment;
use App\Models\EstablishmentSubscription;
use App\Models\Organization;
use App\Models\PlatformExchangeRate;
use App\Models\Role;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class OrganizationSubscriptionControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_convertit_le_prix_avec_le_taux_botangi_et_confirme_le_webhook_cinetpay(): void
    {
        config()->set('services.payment.driver', 'cinetpay');
        config()->set('services.cinetpay.api_key', 'sk_test_botangi');
        config()->set('services.cinetpay.api_password', 'sandbox-password');
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        [$user, $establishment, $subscription] = $this->creerEspaceAvecAbonnement();
        PlatformExchangeRate::query()->create([
            'effective_date' => now('Africa/Kinshasa')->toDateString(),
            'cdf_per_usd' => '2800.000000',
        ]);
        $this->assertNotNull(PlatformExchangeRate::query()
            ->whereDate('effective_date', now('Africa/Kinshasa')->toDateString())
            ->latest('effective_date')
            ->first());

        Http::fake([
            'api.cinetpay.net/v1/oauth/login' => Http::response(['access_token' => 'jeton-test'], 200),
            'api.cinetpay.net/v1/payment' => Http::response([
                'code' => 200,
                'status' => 'OK',
                'payment_url' => 'https://secure.cinetpay.net/pay/test-token',
                'payment_token' => 'payment-token',
                'notify_token' => 'notification-secret',
                'transaction_id' => 'cinetpay-transaction-1',
            ], 200),
        ]);

        $checkoutResponse = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/establishments/{$establishment->id}/subscription/payments", [
                'currency' => 'CDF',
                'phone_number' => '+243812345678',
            ])
            ->assertCreated()
            ->assertJsonPath('data.amount_original', '20.00')
            ->assertJsonPath('data.currency_original', 'USD')
            ->assertJsonPath('data.amount_settled', '56000.00')
            ->assertJsonPath('data.currency_settled', 'CDF')
            ->assertJsonPath('data.exchange_rate', '2800.000000')
            ->assertJsonPath('data.exchange_rate_scope', 'platform');

        $this->postJson("/api/v1/establishments/{$establishment->id}/subscription/payments", [
            'currency' => 'CDF',
            'phone_number' => '+243812345678',
        ])->assertOk()
            ->assertJsonPath('data.checkout_url', $checkoutResponse->json('data.checkout_url'));
        $this->assertDatabaseCount('subscription_payments', 1);

        Http::assertSent(fn (HttpRequest $request): bool => str_ends_with($request->url(), '/v1/payment')
            && $request->data()['amount'] === 56000
            && is_int($request->data()['amount'])
            && $request->data()['currency'] === 'CDF');

        $payment = SubscriptionPayment::query()->firstOrFail();
        $this->assertSame(hash('sha256', 'notification-secret'), $payment->notify_token_hash);
        $this->assertSame(56000, $payment->provider_amount);

        $this->postJson('/api/v1/webhooks/cinetpay', [
            'merchant_transaction_id' => $payment->merchant_transaction_id,
            'notify_token' => 'mauvais-jeton',
        ])->assertUnauthorized();

        Http::fake([
            'api.cinetpay.net/v1/payment/*' => Http::response([
                'code' => 100,
                'status' => 'SUCCESS',
                'merchant_transaction_id' => $payment->merchant_transaction_id,
                'transaction_id' => 'cinetpay-transaction-1',
                'amount' => 56000,
                'currency' => 'CDF',
            ], 200),
        ]);

        $notification = [
            'merchant_transaction_id' => $payment->merchant_transaction_id,
            'notify_token' => 'notification-secret',
        ];

        $this->postJson('/api/v1/webhooks/cinetpay', $notification)->assertOk();
        $this->postJson('/api/v1/webhooks/cinetpay', $notification)->assertOk();

        $this->assertSame('succeeded', $payment->fresh()->status);
        $this->assertSame('active', $subscription->fresh()->status);
    }

    public function test_le_paiement_fake_peut_etre_simule_sans_appel_a_cinetpay(): void
    {
        config()->set('services.payment.driver', 'fake');
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        [$user, $establishment, $subscription] = $this->creerEspaceAvecAbonnement();

        $checkout = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/establishments/{$establishment->id}/subscription/payments", [
                'currency' => 'USD',
                'phone_number' => '+243812345678',
            ])
            ->assertCreated()
            ->assertJsonPath('data.provider', 'fake')
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.checkout_url', null);

        $payment = SubscriptionPayment::query()->firstOrFail();
        $this->assertSame('fake', $payment->provider);

        $this->getJson("/api/v1/establishments/{$establishment->id}/subscription/payments/{$payment->id}")
            ->assertOk()
            ->assertJsonPath('data.status', 'pending');

        $this->postJson("/api/v1/establishments/{$establishment->id}/subscription/payments/{$payment->id}/simulate", [
            'outcome' => 'succeeded',
        ])->assertOk()->assertJsonPath('data.status', 'succeeded');

        $this->assertSame('active', $subscription->fresh()->status);
        Http::assertNothingSent();
    }

    public function test_un_echec_fake_ne_active_pas_l_abonnement(): void
    {
        config()->set('services.payment.driver', 'fake');
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        [$user, $establishment, $subscription] = $this->creerEspaceAvecAbonnement();
        $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/establishments/{$establishment->id}/subscription/payments", [
                'currency' => 'USD',
                'phone_number' => '+243812345678',
            ])
            ->assertCreated();

        $payment = SubscriptionPayment::query()->firstOrFail();
        $this->postJson("/api/v1/establishments/{$establishment->id}/subscription/payments/{$payment->id}/simulate", [
            'outcome' => 'failed',
        ])->assertOk()->assertJsonPath('data.status', 'failed');

        $this->assertSame('trialing', $subscription->fresh()->status);
        Http::assertNothingSent();
    }

    public function test_refuse_la_conversion_si_botangi_n_a_pas_saisi_de_taux(): void
    {
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        [$user, $establishment] = $this->creerEspaceAvecAbonnement();

        $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/establishments/{$establishment->id}/subscription/payments", [
                'currency' => 'CDF',
                'phone_number' => '+243812345678',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['currency']);
    }

    public function test_bloque_les_donnees_scolaires_apres_l_essai_et_garde_la_facturation_accessible(): void
    {
        $this->seed([PermissionSeeder::class, RoleSeeder::class]);
        [$user, $establishment, $subscription] = $this->creerEspaceAvecAbonnement();
        $subscription->update(['trial_ends_at' => now()->subMinute()]);
        $this->actingAs($user, 'sanctum');

        $this->getJson("/api/v1/establishments/{$establishment->id}/students")
            ->assertStatus(402)
            ->assertJsonPath('code', 'subscription_required');

        $this->assertSame('expired', $subscription->fresh()->status);

        $this->getJson("/api/v1/organizations/{$establishment->organization_id}/subscription")
            ->assertOk();
    }

    /** @return array{User, Establishment, EstablishmentSubscription} */
    private function creerEspaceAvecAbonnement(): array
    {
        $user = User::factory()->create(['is_active' => true]);
        $organization = Organization::query()->create(['name' => 'Groupe de test']);
        $establishment = Establishment::query()->create([
            'organization_id' => $organization->getKey(),
            'name' => 'École de test',
            'matricule_prefix' => 'TST',
        ]);
        $role = Role::query()->where('code', 'organization.manager')->firstOrFail();
        $user->organizationRoles()->attach($role->getKey(), [
            'organization_id' => $organization->getKey(),
            'valid_from' => now()->subMinute(),
        ]);
        $plan = SubscriptionPlan::query()->create([
            'code' => 'annuel-test',
            'name' => 'Annuel de test',
            'amount' => 20,
            'currency' => 'USD',
            'billing_interval' => 'yearly',
            'trial_days' => 14,
            'is_active' => true,
        ]);
        $subscription = EstablishmentSubscription::query()->create([
            'establishment_id' => $establishment->getKey(),
            'subscription_plan_id' => $plan->getKey(),
            'status' => 'trialing',
            'trial_starts_at' => now(),
            'trial_ends_at' => now()->addDays(14),
        ]);

        return [$user, $establishment, $subscription];
    }
}
