<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\EstablishmentResource;
use App\Models\Establishment;
use App\Models\Organization;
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
            ])
            ->latest()
            ->get();

        return EstablishmentResource::collection($establishments);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'organization_id' => ['required', 'integer', 'exists:organizations,id'],
            'name' => ['required', 'string', 'max:255'],
            'matricule_prefix' => ['required', 'string', 'regex:/^[A-Za-z]{3,4}$/'],
        ]);

        $organization = Organization::query()->findOrFail($validated['organization_id']);
        $establishment = $organization->establishments()
            ->create([
                'name' => trim($validated['name']),
                'matricule_prefix' => strtoupper($validated['matricule_prefix']),
            ])
            ->load([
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
