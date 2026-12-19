<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AcademicPeriodResource;
use App\Models\AcademicPeriod;
use App\Models\Establishment;
use App\Models\SchoolYear;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentAcademicPeriodController extends Controller
{
    public function index(Request $request, Establishment $establishment): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'school_year_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('school_years', 'id')->where(fn (QueryBuilder $query) => $query->where('establishment_id', $establishment->id)),
            ],
        ]);

        $schoolYear = isset($validated['school_year_id'])
            ? $establishment->schoolYears()->findOrFail($validated['school_year_id'])
            : $establishment->schoolYears()->where('is_current', true)->first();

        if (! $schoolYear instanceof SchoolYear) {
            return AcademicPeriodResource::collection(collect());
        }

        return AcademicPeriodResource::collection(
            $schoolYear->academicPeriods()->orderBy('position')->orderBy('id')->get(),
        );
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $this->trimLabel($request);
        $validated = $request->validate([
            'school_year_id' => [
                'required',
                'integer',
                Rule::exists('school_years', 'id')->where(fn (QueryBuilder $query) => $query->where('establishment_id', $establishment->id)),
            ],
            'label' => [
                'required',
                'string',
                'max:64',
                Rule::unique('academic_periods', 'label')->where(fn (QueryBuilder $query) => $query->where('school_year_id', $request->input('school_year_id'))),
            ],
            'position' => [
                'required',
                'integer',
                'min:1',
                Rule::unique('academic_periods', 'position')->where(fn (QueryBuilder $query) => $query->where('school_year_id', $request->input('school_year_id'))),
            ],
        ]);

        $period = AcademicPeriod::query()->create([
            ...$validated,
            'label' => trim($validated['label']),
            'is_open' => true,
        ]);

        return (new AcademicPeriodResource($period))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function update(Request $request, Establishment $establishment, AcademicPeriod $academicPeriod): JsonResponse
    {
        abort_unless(
            (string) $academicPeriod->schoolYear()->value('establishment_id') === (string) $establishment->id,
            Response::HTTP_NOT_FOUND,
        );

        $this->trimLabel($request);
        $validated = $request->validate([
            'label' => [
                'sometimes',
                'required',
                'string',
                'max:64',
                Rule::unique('academic_periods', 'label')
                    ->ignore($academicPeriod->id)
                    ->where(fn (QueryBuilder $query) => $query->where('school_year_id', $academicPeriod->school_year_id)),
            ],
            'position' => [
                'sometimes',
                'required',
                'integer',
                'min:1',
                Rule::unique('academic_periods', 'position')
                    ->ignore($academicPeriod->id)
                    ->where(fn (QueryBuilder $query) => $query->where('school_year_id', $academicPeriod->school_year_id)),
            ],
            'is_open' => ['sometimes', 'boolean'],
        ]);

        $academicPeriod->update($validated);

        return (new AcademicPeriodResource($academicPeriod->refresh()))->response();
    }

    private function trimLabel(Request $request): void
    {
        if (is_string($request->input('label'))) {
            $request->merge(['label' => trim($request->input('label'))]);
        }
    }
}
