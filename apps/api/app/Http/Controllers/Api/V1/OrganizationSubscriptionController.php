<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Establishment;
use App\Models\EstablishmentSubscription;
use App\Models\Organization;
use App\Models\PlatformExchangeRate;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Payments\SubscriptionPaymentGateway;
use App\Services\CinetPayService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class OrganizationSubscriptionController extends Controller
{
    public function show(Organization $organization): JsonResponse
    {
        $subscriptions = EstablishmentSubscription::query()
            ->with([
                'establishment:id,organization_id,name',
                'plan:id,name,amount,currency,billing_interval,trial_days',
                'payments' => fn ($query) => $query->latest()->limit(5),
            ])
            ->whereHas('establishment', fn ($query) => $query->where('organization_id', $organization->getKey()))
            ->latest()
            ->get()
            ->unique('establishment_id')
            ->values();

        return response()->json([
            'data' => $subscriptions->map(fn (EstablishmentSubscription $subscription): array => $this->subscriptionPayload($subscription)),
        ]);
    }

    public function choosePlan(Request $request, Organization $organization): JsonResponse
    {
        $validated = $request->validate([
            'establishment_id' => ['required', 'integer'],
            'plan_id' => ['required', 'integer', 'exists:subscription_plans,id'],
        ]);

        $establishment = $organization->establishments()->find($validated['establishment_id']);
        $plan = SubscriptionPlan::query()->where('is_active', true)->find($validated['plan_id']);

        if ($establishment === null || $plan === null) {
            throw ValidationException::withMessages([
                'establishment_id' => ['Choisissez une offre et un établissement de votre organisation.'],
            ]);
        }

        $subscription = DB::transaction(function () use ($establishment, $plan): EstablishmentSubscription {
            $current = EstablishmentSubscription::query()
                ->where('establishment_id', $establishment->getKey())
                ->whereIn('status', ['pending_verification', 'trialing', 'pending_payment', 'active'])
                ->latest()
                ->lockForUpdate()
                ->first();

            if ($current !== null && in_array($current->status, ['pending_verification', 'trialing', 'pending_payment', 'active'], true)) {
                if ($current->payments()->where('status', 'pending')->exists()) {
                    throw ValidationException::withMessages([
                        'plan_id' => ['Un paiement est encore en cours. Attendez sa confirmation avant de changer d’offre.'],
                    ]);
                }

                $current->update(['subscription_plan_id' => $plan->getKey()]);

                return $current->load(['establishment', 'plan']);
            }

            return EstablishmentSubscription::query()->create([
                'establishment_id' => $establishment->getKey(),
                'subscription_plan_id' => $plan->getKey(),
                'status' => 'pending_payment',
            ])->load(['establishment', 'plan']);
        });

        return response()->json(['data' => $this->subscriptionPayload($subscription)], Response::HTTP_CREATED);
    }

    public function checkout(Request $request, Establishment $establishment, SubscriptionPaymentGateway $gateway): JsonResponse
    {
        $validated = $request->validate([
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'phone_number' => ['required', 'string', 'regex:/^\+[1-9][0-9]{7,14}$/'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $subscription = $establishment->subscriptions()
            ->with('plan')
            ->whereIn('status', ['trialing', 'pending_payment', 'expired', 'active'])
            ->latest()
            ->first();

        if ($subscription === null || $subscription->plan->amount <= 0) {
            throw ValidationException::withMessages([
                'plan_id' => ['Sélectionnez d’abord une offre payante pour cet établissement.'],
            ]);
        }

        [$settledAmount, $rate, $rateDate] = $this->settlementAmount(
            $subscription->plan,
            $validated['currency'],
        );
        $providerAmount = (int) round((float) $settledAmount, 0, PHP_ROUND_HALF_UP);

        $minimumProviderAmount = $gateway->name() === 'cinetpay' ? 100 : 1;

        if ($providerAmount < $minimumProviderAmount || $providerAmount > 2500000) {
            throw ValidationException::withMessages([
                'currency' => ['Le montant calculé doit être compris entre 100 et 2 500 000 dans la devise choisie pour CinetPay.'],
            ]);
        }

        $payment = DB::transaction(function () use ($gateway, $providerAmount, $rate, $rateDate, $subscription, $validated): SubscriptionPayment {
            $lockedSubscription = EstablishmentSubscription::query()->lockForUpdate()->findOrFail($subscription->getKey());
            $existingPayment = $lockedSubscription->payments()
                ->where('status', 'pending')
                ->latest()
                ->lockForUpdate()
                ->first();

            if ($existingPayment !== null) {
                if ($existingPayment->provider === 'fake' || $existingPayment->checkout_url !== null) {
                    return $existingPayment;
                }

                throw ValidationException::withMessages([
                    'payment' => ['Un paiement est déjà en cours de préparation pour cet établissement. Réessayez dans quelques instants.'],
                ]);
            }

            return $lockedSubscription->payments()->create([
                'provider' => $gateway->name(),
                'merchant_transaction_id' => 'BOT'.now()->format('ymdHis').Str::upper(Str::random(8)),
                'status' => 'pending',
                'amount_original' => $lockedSubscription->plan->amount,
                'currency_original' => $lockedSubscription->plan->currency,
                'amount_settled' => number_format($providerAmount, 2, '.', ''),
                'currency_settled' => $validated['currency'],
                'billing_interval' => $lockedSubscription->plan->billing_interval,
                'exchange_rate' => $rate,
                'exchange_rate_date' => $rateDate,
                'exchange_rate_scope' => 'platform',
                'provider_amount' => $providerAmount,
                'provider_currency' => $validated['currency'],
            ]);
        });

        if ($payment->checkout_url !== null || ($payment->provider === 'fake' && ! $payment->wasRecentlyCreated)) {
            return response()->json(['data' => $this->paymentPayload($payment)], $payment->wasRecentlyCreated ? Response::HTTP_CREATED : Response::HTTP_OK);
        }

        try {
            $providerResponse = $gateway->start($payment, $user, $validated['phone_number']);
        } catch (Throwable $exception) {
            $payment->update(['status' => 'failed']);

            report($exception);

            return response()->json([
                'message' => 'Le paiement CinetPay est temporairement indisponible. Vérifiez sa configuration et réessayez.',
            ], Response::HTTP_SERVICE_UNAVAILABLE);
        }

        $notifyToken = $providerResponse['notify_token'];

        if ($gateway->name() === 'cinetpay' && (! is_string($notifyToken) || $notifyToken === '')) {
            $payment->update(['status' => 'failed']);

            return response()->json([
                'message' => 'CinetPay n’a pas fourni le jeton requis pour sécuriser le retour du paiement.',
            ], Response::HTTP_SERVICE_UNAVAILABLE);
        }

        $payment->update([
            'provider_transaction_id' => $providerResponse['transaction_id'],
            'provider_payment_token' => $providerResponse['payment_token'],
            'notify_token_hash' => is_string($notifyToken) ? hash('sha256', $notifyToken) : null,
            'checkout_url' => $providerResponse['payment_url'],
            'provider_metadata' => $providerResponse['metadata'],
        ]);

        return response()->json(['data' => $this->paymentPayload($payment->refresh())], Response::HTTP_CREATED);
    }

    public function paymentStatus(
        Establishment $establishment,
        SubscriptionPayment $payment,
        CinetPayService $cinetPay,
    ): JsonResponse {
        abort_unless((int) $payment->subscription()->value('establishment_id') === (int) $establishment->getKey(), Response::HTTP_NOT_FOUND);

        if ($payment->provider === 'cinetpay' && $payment->status !== 'succeeded') {
            try {
                $this->syncPaymentStatus($payment, $cinetPay->status($payment->merchant_transaction_id));
            } catch (Throwable $exception) {
                report($exception);

                return response()->json([
                    'message' => 'Le statut du paiement n’est pas encore disponible auprès de CinetPay.',
                ], Response::HTTP_SERVICE_UNAVAILABLE);
            }

            $payment->refresh();
        }

        return response()->json(['data' => $this->paymentPayload($payment)]);
    }

    public function simulatePayment(Request $request, Establishment $establishment, SubscriptionPayment $payment): JsonResponse
    {
        abort_unless(app()->environment('local', 'testing'), Response::HTTP_NOT_FOUND);
        abort_unless($payment->provider === 'fake', Response::HTTP_NOT_FOUND);
        abort_unless((int) $payment->subscription()->value('establishment_id') === (int) $establishment->getKey(), Response::HTTP_NOT_FOUND);

        $validated = $request->validate([
            'outcome' => ['required', Rule::in(['succeeded', 'failed'])],
        ]);
        $succeeded = $validated['outcome'] === 'succeeded';

        $this->syncPaymentStatus($payment, [
            'merchant_transaction_id' => $payment->merchant_transaction_id,
            'status' => $succeeded ? 'SUCCESS' : 'FAILED',
            'code' => $succeeded ? 100 : 2003,
            'transaction_id' => $payment->provider_transaction_id,
            'amount' => $payment->provider_amount,
            'currency' => $payment->provider_currency,
            'simulated' => true,
        ]);

        return response()->json(['data' => $this->paymentPayload($payment->refresh())]);
    }

    public function webhook(Request $request, CinetPayService $cinetPay): JsonResponse
    {
        $validated = $request->validate([
            'merchant_transaction_id' => ['required', 'string', 'max:30'],
            'notify_token' => ['required', 'string', 'max:255'],
        ]);
        $payment = SubscriptionPayment::query()
            ->where('merchant_transaction_id', $validated['merchant_transaction_id'])
            ->firstOrFail();

        abort_unless($payment->provider === 'cinetpay', Response::HTTP_NOT_FOUND);

        if ($payment->notify_token_hash === null
            || ! hash_equals($payment->notify_token_hash, hash('sha256', $validated['notify_token']))) {
            abort(Response::HTTP_UNAUTHORIZED);
        }

        if ($payment->status !== 'succeeded') {
            try {
                $this->syncPaymentStatus($payment, $cinetPay->status($payment->merchant_transaction_id));
            } catch (Throwable $exception) {
                report($exception);

                return response()->json([
                    'message' => 'CinetPay sera interrogé de nouveau lors d’une prochaine notification.',
                ], Response::HTTP_SERVICE_UNAVAILABLE);
            }
        }

        return response()->json(['message' => 'Notification reçue.']);
    }

    /** @return array{0: string, 1: string, 2: string|null} */
    private function settlementAmount(SubscriptionPlan $plan, string $currency): array
    {
        if ($plan->currency === $currency) {
            return [number_format((float) $plan->amount, 2, '.', ''), '1.000000', null];
        }

        $rate = PlatformExchangeRate::query()
            ->whereDate('effective_date', now('Africa/Kinshasa')->toDateString())
            ->latest('effective_date')
            ->first();

        if ($rate === null) {
            throw ValidationException::withMessages([
                'currency' => ['Le taux CDF/USD de la plateforme n’est pas encore enregistré pour convertir cette offre.'],
            ]);
        }

        $amount = $plan->currency === 'USD'
            ? (float) $plan->amount * (float) $rate->cdf_per_usd
            : (float) $plan->amount / (float) $rate->cdf_per_usd;

        return [
            number_format(round($amount, 0, PHP_ROUND_HALF_UP), 2, '.', ''),
            $rate->cdf_per_usd,
            $rate->effective_date->toDateString(),
        ];
    }

    /** @param  array<string, mixed>  $providerStatus */
    private function syncPaymentStatus(SubscriptionPayment $payment, array $providerStatus): void
    {
        $transactionReference = $providerStatus['merchant_transaction_id'] ?? null;

        if (! is_string($transactionReference) || $transactionReference !== $payment->merchant_transaction_id) {
            return;
        }

        $status = strtoupper((string) ($providerStatus['status'] ?? ''));
        $code = (int) ($providerStatus['code'] ?? 0);
        $isSuccessful = $status === 'SUCCESS' || $code === 100;
        $isFailed = in_array($status, ['FAILED', 'EXPIRED', 'INSUFFICIENT_BALANCE'], true)
            || in_array($code, [2003, 2005, 2010], true);

        if (! $isSuccessful && ! $isFailed) {
            return;
        }

        DB::transaction(function () use ($isFailed, $payment, $providerStatus): void {
            $lockedPayment = SubscriptionPayment::query()->lockForUpdate()->find($payment->getKey());

            if ($lockedPayment === null || $lockedPayment->status === 'succeeded') {
                return;
            }

            if ($isFailed) {
                $lockedPayment->update([
                    'status' => 'failed',
                    'provider_metadata' => [
                        ...($lockedPayment->provider_metadata ?? []),
                        'verified_status' => $providerStatus['status'] ?? null,
                        'verified_code' => $providerStatus['code'] ?? null,
                    ],
                ]);

                return;
            }

            $providerAmount = $providerStatus['amount'] ?? null;
            $providerCurrency = $providerStatus['currency'] ?? null;
            $providerTransactionId = $providerStatus['transaction_id'] ?? null;

            if ((is_numeric($providerAmount) && (int) $providerAmount !== $lockedPayment->provider_amount)
                || (is_string($providerCurrency) && $providerCurrency !== $lockedPayment->provider_currency)
                || (is_string($providerTransactionId) && $lockedPayment->provider_transaction_id !== null
                    && $providerTransactionId !== $lockedPayment->provider_transaction_id)) {
                return;
            }

            $lockedPayment->update([
                'status' => 'succeeded',
                'provider_transaction_id' => is_string($providerTransactionId) ? $providerTransactionId : $lockedPayment->provider_transaction_id,
                'paid_at' => now(),
                'provider_metadata' => [
                    ...($lockedPayment->provider_metadata ?? []),
                    'verified_status' => $providerStatus['status'] ?? null,
                    'verified_code' => $providerStatus['code'] ?? null,
                ],
            ]);

            $subscription = $lockedPayment->subscription()->lockForUpdate()->first();

            if ($subscription !== null) {
                $startsAt = $subscription->current_period_ends_at?->isFuture()
                    ? $subscription->current_period_ends_at->copy()
                    : now();
                $endsAt = $lockedPayment->billing_interval === 'monthly'
                    ? $startsAt->copy()->addMonth()
                    : $startsAt->copy()->addYear();

                $subscription->update([
                    'status' => 'active',
                    'current_period_starts_at' => $startsAt,
                    'current_period_ends_at' => $endsAt,
                ]);
            }
        });
    }

    /** @return array<string, mixed> */
    private function subscriptionPayload(EstablishmentSubscription $subscription): array
    {
        $subscription->loadMissing('payments');

        return [
            'id' => (string) $subscription->getKey(),
            'establishment_id' => (string) $subscription->establishment_id,
            'establishment_name' => $subscription->establishment->name,
            'plan' => [
                'id' => (string) $subscription->plan->getKey(),
                'name' => $subscription->plan->name,
                'amount' => $subscription->plan->amount,
                'currency' => $subscription->plan->currency,
                'billing_interval' => $subscription->plan->billing_interval,
                'trial_days' => $subscription->plan->trial_days,
            ],
            'status' => $subscription->status,
            'trial_starts_at' => $subscription->trial_starts_at?->toISOString(),
            'trial_ends_at' => $subscription->trial_ends_at?->toISOString(),
            'current_period_ends_at' => $subscription->current_period_ends_at?->toISOString(),
            'payments' => $subscription->payments
                ->sortByDesc('created_at')
                ->take(5)
                ->map(fn (SubscriptionPayment $payment): array => [
                    'id' => (string) $payment->getKey(),
                    'provider' => $payment->provider,
                    'status' => $payment->status,
                    'amount_settled' => $payment->amount_settled,
                    'currency_settled' => $payment->currency_settled,
                    'created_at' => $payment->created_at?->toISOString(),
                ])
                ->values()
                ->all(),
        ];
    }

    /** @return array<string, mixed> */
    private function paymentPayload(SubscriptionPayment $payment): array
    {
        return [
            'id' => (string) $payment->getKey(),
            'provider' => $payment->provider,
            'merchant_transaction_id' => $payment->merchant_transaction_id,
            'status' => $payment->status,
            'amount_original' => $payment->amount_original,
            'currency_original' => $payment->currency_original,
            'amount_settled' => $payment->amount_settled,
            'currency_settled' => $payment->currency_settled,
            'exchange_rate' => $payment->exchange_rate,
            'exchange_rate_date' => $payment->exchange_rate_date?->toDateString(),
            'exchange_rate_scope' => $payment->exchange_rate_scope,
            'paid_at' => $payment->paid_at?->toISOString(),
            'checkout_url' => $payment->checkout_url,
        ];
    }
}
