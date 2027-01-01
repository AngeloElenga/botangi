<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\EstablishmentResource;
use App\Models\Establishment;
use App\Models\EstablishmentSubscription;
use App\Models\Organization;
use App\Models\SubscriptionPlan;
use App\Services\EstablishmentCodeGenerator;
use App\Services\EstablishmentLocation;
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
                }, 'province:id,name', 'city:id,name', 'commune:id,name', 'quartier:id,name'])
                ->orderBy('name')
                ->get(),
        );
    }

    public function store(Request $request, Organization $organization): JsonResponse
    {
        $validated = $request->validate(array_merge([
            'name' => ['required', 'string', 'max:255'],
        ], EstablishmentLocation::rules($request)));
        $plan = SubscriptionPlan::query()
            ->where('code', 'decouverte')
            ->where('is_active', true)
            ->first();

        if (! $plan instanceof SubscriptionPlan) {
            throw ValidationException::withMessages([
                'plan_id' => ['Aucune offre de démarrage active n’est disponible. Contactez BOTANGI.'],
            ]);
        }

        $owner = $request->user();
        $establishment = DB::transaction(function () use ($organization, $plan, $validated, $owner): Establishment {
            $establishment = $organization->establishments()->create([
                'name' => trim($validated['name']),
                'matricule_prefix' => EstablishmentCodeGenerator::matriculePrefix($validated['name']),
                'directeur_user_id' => $owner?->getKey(),
                'directeur_nom' => $owner?->name,
                'telephone' => $owner?->phone,
                'email' => $owner?->email,
            ] + EstablishmentLocation::values($validated));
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
            'province:id,name',
            'city:id,name',
            'commune:id,name',
            'quartier:id,name',
        ]);

        return (new EstablishmentResource($establishment))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function update(Request $request, Organization $organization, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate(array_merge([
            'name' => ['required', 'string', 'max:255'],
        ], EstablishmentLocation::rules($request)));

        $establishment = $organization->establishments()->findOrFail($establishment->getKey());
        $establishment->update([
            'name' => trim($validated['name']),
        ] + EstablishmentLocation::values($validated));

        $establishment->load([
            'organization:id,name',
            'schoolProfiles' => function (HasMany $query): void {
                $query->latest('id');
            },
            'province:id,name',
            'city:id,name',
            'commune:id,name',
            'quartier:id,name',
        ]);

        return (new EstablishmentResource($establishment))->response();
    }
}
