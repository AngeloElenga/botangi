<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\EstablishmentResource;
use App\Models\Establishment;
use App\Models\EstablishmentSubscription;
use App\Models\Organization;
use App\Models\SubscriptionPlan;
use App\Services\EstablishmentCodeGenerator;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class OrganizationEstablishmentController extends Controller
{
    public function index(Organization $organization): AnonymousResourceCollection
    {
        return EstablishmentResource::collection(
            $organization->establishments()
                ->with(['organization:id,name', 'schoolProfiles' => function (HasMany $query): void {
                    $query->latest('id');
                }])
                ->orderBy('name')
                ->get(),
        );
    }

    public function store(Request $request, Organization $organization): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
        ]);
        $plan = SubscriptionPlan::query()
            ->where('code', 'decouverte')
            ->where('is_active', true)
            ->first();

        if (! $plan instanceof SubscriptionPlan) {
            throw ValidationException::withMessages([
                'plan_id' => ['Aucune offre de démarrage active n’est disponible. Contactez BOTANGI.'],
            ]);
        }

        $establishment = DB::transaction(function () use ($organization, $plan, $validated): Establishment {
            $establishment = $organization->establishments()->create([
                'name' => trim($validated['name']),
                'matricule_prefix' => EstablishmentCodeGenerator::matriculePrefix($validated['name']),
            ]);
            $trialDays = (int) $plan->trial_days;
            $trialStartsAt = now();

            EstablishmentSubscription::query()->create([
                'establishment_id' => $establishment->getKey(),
                'subscription_plan_id' => $plan->getKey(),
                'trial_days' => $trialDays,
                'status' => $trialDays > 0 ? 'trialing' : 'pending_payment',
                'trial_starts_at' => $trialDays > 0 ? $trialStartsAt : null,
                'trial_ends_at' => $trialDays > 0 ? $trialStartsAt->copy()->addDays($trialDays) : null,
            ]);

            return $establishment;
        });

        $establishment->load([
            'organization:id,name',
            'schoolProfiles' => function (HasMany $query): void {
                $query->latest('id');
            },
        ]);

        return (new EstablishmentResource($establishment))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }
}
