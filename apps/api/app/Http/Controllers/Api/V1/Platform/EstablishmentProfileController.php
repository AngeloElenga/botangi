<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\EstablishmentProfileResource;
use App\Models\Establishment;
use App\Models\EstablishmentProfile;
use App\Models\EstablishmentProfileOption;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentProfileController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'establishment_id' => ['required', 'integer', 'exists:establishments,id'],
        ]);

        $establishment = Establishment::query()->findOrFail($validated['establishment_id']);
        $profile = $establishment->schoolProfiles()->latest('id')->first();
        $requiresManagementNetwork = $request->input('administrative_status') === EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE;
        $validated = $request->validate([
            'school_type' => [
                'required',
                'string',
                'max:255',
                Rule::in($this->availableLabels(
                    $establishment,
                    EstablishmentProfileOption::SCHOOL_TYPE,
                    $profile?->school_type,
                )),
            ],
            'administrative_status' => [
                'nullable',
                'string',
                'max:255',
                Rule::in($this->availableLabels(
                    $establishment,
                    EstablishmentProfileOption::ADMINISTRATIVE_STATUS,
                    $profile?->administrative_status,
                )),
            ],
            'management_network' => [
                'nullable',
                'string',
                Rule::requiredIf($requiresManagementNetwork),
                Rule::prohibitedIf(! $requiresManagementNetwork),
                Rule::in(array_keys(EstablishmentProfile::MANAGEMENT_NETWORKS)),
            ],
        ]);
        $wasCreated = $profile === null;
        $profileData = [
            'school_type' => $validated['school_type'],
            'administrative_status' => $validated['administrative_status'] ?? null,
            'management_network' => $validated['management_network'] ?? null,
        ];

        if ($profile === null) {
            $profile = $establishment->schoolProfiles()->create($profileData);
        } else {
            $profile->update($profileData);
        }

        return (new EstablishmentProfileResource($profile))
            ->response()
            ->setStatusCode($wasCreated ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    /** @return list<string> */
    private function availableLabels(Establishment $establishment, string $field, ?string $currentValue): array
    {
        $labels = EstablishmentProfileOption::query()
            ->where('field', $field)
            ->where('is_active', true)
            ->where(function (Builder $query) use ($establishment): void {
                $query->whereNull('organization_id')
                    ->orWhere('organization_id', $establishment->organization_id);
            })
            ->pluck('label')
            ->all();

        if ($currentValue !== null) {
            $labels[] = $currentValue;
        }

        return array_values(array_unique($labels));
    }
}
