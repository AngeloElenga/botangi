<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\EstablishmentSubscription;
use App\Models\SubscriptionPlan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class SubscriptionPlanController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => SubscriptionPlan::query()->orderBy('amount')->orderBy('name')->get()
                ->map(fn (SubscriptionPlan $plan): array => $this->payload($plan)),
        ]);
    }

    public function subscriptions(): JsonResponse
    {
        return response()->json([
            'data' => EstablishmentSubscription::query()
                ->with(['establishment.organization:id,name', 'plan:id,name,amount,currency,billing_interval'])
                ->latest()
                ->get()
                ->map(fn (EstablishmentSubscription $subscription): array => [
                    'id' => (string) $subscription->getKey(),
                    'establishment_id' => (string) $subscription->establishment_id,
                    'establishment_name' => $subscription->establishment->name,
                    'organization_name' => $subscription->establishment->organization->name,
                    'plan_name' => $subscription->plan->name,
                    'plan_amount' => $subscription->plan->amount,
                    'plan_currency' => $subscription->plan->currency,
                    'billing_interval' => $subscription->plan->billing_interval,
                    'status' => $subscription->status,
                    'trial_starts_at' => $subscription->trial_starts_at?->toISOString(),
                    'trial_ends_at' => $subscription->trial_ends_at?->toISOString(),
                    'current_period_ends_at' => $subscription->current_period_ends_at?->toISOString(),
                ]),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate($this->rules());
        $this->validateProviderMinimum($validated['amount']);
        $validated['code'] = Str::lower($validated['code']);
        $validated['name'] = trim($validated['name']);

        $plan = SubscriptionPlan::query()->create($validated);

        return response()->json(['data' => $this->payload($plan)], Response::HTTP_CREATED);
    }

    public function update(Request $request, SubscriptionPlan $plan): JsonResponse
    {
        $validated = $request->validate($this->rules($plan));
        $this->validateProviderMinimum($validated['amount']);
        $validated['code'] = Str::lower($validated['code']);
        $validated['name'] = trim($validated['name']);
        $plan->update($validated);

        return response()->json(['data' => $this->payload($plan->refresh())]);
    }

    /** @return array<string, mixed> */
    private function rules(?SubscriptionPlan $plan = null): array
    {
        return [
            'code' => ['required', 'string', 'max:60', 'alpha_dash', Rule::unique('subscription_plans', 'code')->ignore($plan?->getKey())],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:1000'],
            'amount' => ['required', 'numeric', 'min:0', 'max:2500000', 'decimal:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'billing_interval' => ['required', Rule::in(['monthly', 'yearly'])],
            'trial_days' => ['required', 'integer', 'min:0', 'max:90'],
            'is_active' => ['required', 'boolean'],
        ];
    }

    /** @return array<string, mixed> */
    private function payload(SubscriptionPlan $plan): array
    {
        return [
            'id' => (string) $plan->getKey(),
            'code' => $plan->code,
            'name' => $plan->name,
            'description' => $plan->description,
            'amount' => $plan->amount,
            'currency' => $plan->currency,
            'billing_interval' => $plan->billing_interval,
            'trial_days' => $plan->trial_days,
            'is_active' => $plan->is_active,
        ];
    }

    private function validateProviderMinimum(int|float|string $amount): void
    {
        if ((float) $amount > 0 && (float) $amount < 100) {
            throw ValidationException::withMessages([
                'amount' => ['Un prix payant doit être au moins égal à 100 unités pour respecter le minimum documenté de CinetPay.'],
            ]);
        }
    }
}
