<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\EstablishmentResource;
use App\Models\Establishment;
use App\Services\EstablishmentLocation;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EstablishmentDetailsController extends Controller
{
    public function update(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate(array_merge([
            'name' => ['required', 'string', 'max:255'],
        ], EstablishmentLocation::rules($request)));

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
