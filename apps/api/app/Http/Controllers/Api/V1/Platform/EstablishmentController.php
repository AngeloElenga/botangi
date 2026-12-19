<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\EstablishmentResource;
use App\Models\Establishment;
use App\Models\Organization;
use App\Services\EstablishmentCodeGenerator;
use App\Services\EstablishmentLocation;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        $establishments = Establishment::query()
            ->with([
                'organization:id,name',
                'schoolProfiles' => function (HasMany $query): void {
                    $query->latest('id');
                },
                'province:id,name',
                'city:id,name',
                'commune:id,name',
                'quartier:id,name',
            ])
            ->latest()
            ->get();

        return EstablishmentResource::collection($establishments);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate(array_merge([
            'organization_id' => ['required', 'integer', 'exists:organizations,id'],
            'name' => ['required', 'string', 'max:255'],
        ], EstablishmentLocation::rules($request)));

        $organization = Organization::query()->findOrFail($validated['organization_id']);
        $establishment = $organization->establishments()
            ->create([
                'name' => trim($validated['name']),
                'matricule_prefix' => EstablishmentCodeGenerator::matriculePrefix($validated['name']),
            ] + EstablishmentLocation::values($validated))
            ->load([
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

}
