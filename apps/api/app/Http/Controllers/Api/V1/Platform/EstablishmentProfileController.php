<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\EstablishmentProfileResource;
use App\Models\Establishment;
use App\Models\EstablishmentProfile;
use App\Models\EstablishmentProfileOption;
use App\Services\AcademicModuleCatalog;
use App\Services\AcademicStructureTemplateGenerator;
use App\Services\ClassroomGenerator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentProfileController extends Controller
{
    public function moduleCatalog(AcademicModuleCatalog $catalog): JsonResponse
    {
        return response()->json(['data' => $catalog->all()]);
    }

    public function store(
        Request $request,
        Establishment $establishment,
        AcademicModuleCatalog $moduleCatalog,
        AcademicStructureTemplateGenerator $templateGenerator,
        ClassroomGenerator $classroomGenerator,
    ): JsonResponse {
        $profile = $establishment->schoolProfiles()->latest('id')->first();
        $requiresManagementNetwork = $request->input('administrative_status') === EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE;
        $hasModularSelection = $request->has('academic_modules');
        $rules = [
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
        ];

        if ($hasModularSelection) {
            $rules['academic_modules'] = ['required', 'array', 'min:1'];
            $rules['academic_modules.*'] = ['required', 'string', 'distinct'];
            $rules['academic_options'] = ['nullable', 'array'];
            $rules['academic_options.*'] = ['array'];
            $rules['academic_options.*.*'] = ['string', 'distinct'];
            $rules['custom_academic_options'] = ['nullable', 'array'];
            $rules['custom_academic_options.*'] = ['array'];
            $rules['custom_academic_options.*.*'] = ['string', 'max:120'];
        } else {
            $rules['school_type'] = [
                'required',
                'string',
                'max:255',
                Rule::in($this->availableLabels(
                    $establishment,
                    EstablishmentProfileOption::SCHOOL_TYPE,
                    $profile?->school_type,
                )),
            ];
        }

        $validated = $request->validate($rules);
        $selection = $hasModularSelection
            ? $moduleCatalog->normalizeSelection(
                $validated['academic_modules'],
                $validated['academic_options'] ?? [],
                $validated['custom_academic_options'] ?? [],
            )
            : null;
        $profileData = [
            'school_type' => $selection === null
                ? $validated['school_type']
                : $moduleCatalog->profileLabel($selection['modules']),
            'administrative_status' => $validated['administrative_status'] ?? null,
            'management_network' => $validated['management_network'] ?? null,
        ];
        if ($selection !== null) {
            $profileData['academic_modules'] = $selection['modules'];
            $profileData['academic_options'] = $selection['options'];
            $profileData['custom_academic_options'] = $selection['custom_options'];
        }

        [$profile, $wasCreated] = DB::transaction(function () use (
            $establishment,
            $profileData,
            $hasModularSelection,
            $templateGenerator,
            $classroomGenerator,
        ): array {
            $lockedEstablishment = Establishment::query()
                ->whereKey($establishment->id)
                ->lockForUpdate()
                ->firstOrFail();
            $currentProfile = $lockedEstablishment->schoolProfiles()->latest('id')->first();
            $wasCreated = $currentProfile === null;

            $lockedEstablishment->update([
                'statut_tutelle' => $profileData['administrative_status'],
                'reseau' => $profileData['management_network'],
            ]);

            if ($currentProfile === null) {
                $currentProfile = $lockedEstablishment->schoolProfiles()->create($profileData);
            } else {
                $currentProfile->update($profileData);
            }

            foreach (
                $lockedEstablishment->schoolYears()
                    ->where('is_current', true)
                    ->lockForUpdate()
                    ->get() as $schoolYear
            ) {
                if ($hasModularSelection) {
                    $templateGenerator->completeFor($schoolYear, $currentProfile);
                } else {
                    $templateGenerator->generateFor($schoolYear, $currentProfile);
                }
                $classroomGenerator->generate($schoolYear);
            }

            return [$currentProfile, $wasCreated];
        });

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
