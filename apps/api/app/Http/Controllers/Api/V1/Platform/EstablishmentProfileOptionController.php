<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\EstablishmentProfileOptionResource;
use App\Models\Establishment;
use App\Models\EstablishmentProfileOption;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentProfileOptionController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        $options = EstablishmentProfileOption::query()
            ->with('organization:id,name')
            ->orderBy('field')
            ->orderBy('organization_id')
            ->orderBy('label')
            ->get();

        return EstablishmentProfileOptionResource::collection($options);
    }

    public function indexForEstablishment(Establishment $establishment): AnonymousResourceCollection
    {
        return EstablishmentProfileOptionResource::collection(
            EstablishmentProfileOption::query()
                ->with('organization:id,name')
                ->where('is_active', true)
                ->where(function (Builder $query) use ($establishment): void {
                    $query->whereNull('organization_id')
                        ->orWhere('organization_id', $establishment->organization_id);
                })
                ->orderBy('field')
                ->orderBy('label')
                ->get(),
        );
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'organization_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'field' => ['required', 'string', Rule::in(EstablishmentProfileOption::FIELDS)],
            'label' => ['required', 'string', 'max:255'],
        ]);

        $organizationId = $validated['organization_id'] ?? null;
        $duplicateQuery = EstablishmentProfileOption::query()
            ->where('field', $validated['field'])
            ->where('label', trim($validated['label']));

        if ($organizationId !== null) {
            $duplicateQuery->where(function (Builder $query) use ($organizationId): void {
                $query->whereNull('organization_id')
                    ->orWhere('organization_id', $organizationId);
            });
        }

        if ($duplicateQuery->exists()) {
            throw ValidationException::withMessages([
                'label' => ['Cette option existe déjà dans le périmètre choisi.'],
            ]);
        }

        $option = EstablishmentProfileOption::query()->create([
            'organization_id' => $organizationId,
            'field' => $validated['field'],
            'label' => trim($validated['label']),
            'is_active' => true,
        ])->load('organization:id,name');

        return (new EstablishmentProfileOptionResource($option))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function update(Request $request, EstablishmentProfileOption $option): JsonResponse
    {
        $validated = $request->validate([
            'is_active' => ['required', 'boolean'],
        ]);

        $option->update($validated);
        $option->load('organization:id,name');

        return (new EstablishmentProfileOptionResource($option))->response();
    }
}
