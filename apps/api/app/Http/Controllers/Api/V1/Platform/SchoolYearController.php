<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\SchoolYearResource;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Services\AcademicPeriodCalendarGenerator;
use App\Services\AcademicStructureTemplateGenerator;
use App\Services\ClassroomGenerator;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class SchoolYearController extends Controller
{
    public function index(Establishment $establishment): AnonymousResourceCollection
    {
        return SchoolYearResource::collection(
            $establishment->schoolYears()
                ->orderByDesc('is_current')
                ->orderByDesc('start_date')
                ->orderBy('label')
                ->get(),
        );
    }

    public function store(
        Request $request,
        Establishment $establishment,
        AcademicStructureTemplateGenerator $templateGenerator,
        AcademicPeriodCalendarGenerator $periodCalendarGenerator,
        ClassroomGenerator $classroomGenerator,
    ): JsonResponse {
        $validated = $request->validate([
            'label' => [
                'required',
                'string',
                'max:64',
                Rule::unique('school_years', 'label')->where(function (QueryBuilder $query) use ($establishment): void {
                    $query->where('establishment_id', $establishment->id);
                }),
            ],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'is_current' => ['sometimes', 'boolean'],
            'academic_regime' => ['sometimes', Rule::in(['semestriel', 'trimestriel'])],
        ]);
        $this->validateDateRange($validated['start_date'] ?? null, $validated['end_date'] ?? null);

        $schoolYear = DB::transaction(function () use ($establishment, $validated, $templateGenerator, $periodCalendarGenerator, $classroomGenerator): SchoolYear {
            $lockedEstablishment = Establishment::query()
                ->whereKey($establishment->id)
                ->lockForUpdate()
                ->firstOrFail();
            $isCurrent = (bool) ($validated['is_current'] ?? false);

            if ($isCurrent) {
                $lockedEstablishment->schoolYears()->update(['is_current' => false]);
            }

            $schoolYear = $lockedEstablishment->schoolYears()->create([
                'label' => trim($validated['label']),
                'start_date' => $validated['start_date'] ?? null,
                'end_date' => $validated['end_date'] ?? null,
                'is_current' => $isCurrent,
                'academic_regime' => $validated['academic_regime'] ?? 'semestriel',
            ]);

            $profile = $lockedEstablishment->schoolProfiles()->latest('id')->first();
            $templateGenerator->generateFor($schoolYear, $profile);
            $classroomGenerator->generate($schoolYear);
            $periodCalendarGenerator->generate($schoolYear, $schoolYear->academic_regime);

            return $schoolYear;
        });

        return (new SchoolYearResource($schoolYear))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(
        Request $request,
        Establishment $establishment,
        SchoolYear $schoolYear,
        AcademicPeriodCalendarGenerator $periodCalendarGenerator,
    ): JsonResponse {
        abort_unless((string) $schoolYear->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $validated = $request->validate([
            'label' => [
                'sometimes',
                'required',
                'string',
                'max:64',
                Rule::unique('school_years', 'label')
                    ->ignore($schoolYear->id)
                    ->where(function (QueryBuilder $query) use ($schoolYear): void {
                        $query->where('establishment_id', $schoolYear->establishment_id);
                    }),
            ],
            'start_date' => ['sometimes', 'nullable', 'date'],
            'end_date' => ['sometimes', 'nullable', 'date'],
            'is_current' => ['sometimes', 'boolean'],
            'academic_regime' => ['sometimes', Rule::in(['semestriel', 'trimestriel'])],
        ]);

        $startDate = array_key_exists('start_date', $validated)
            ? $validated['start_date']
            : $schoolYear->start_date?->toDateString();
        $endDate = array_key_exists('end_date', $validated)
            ? $validated['end_date']
            : $schoolYear->end_date?->toDateString();
        $this->validateDateRange($startDate, $endDate);

        $isCurrent = (bool) ($validated['is_current'] ?? $schoolYear->is_current);

        DB::transaction(function () use ($establishment, $schoolYear, $validated, $isCurrent, $periodCalendarGenerator): void {
            if (isset($validated['academic_regime']) && $validated['academic_regime'] !== $schoolYear->academic_regime) {
                $periodCalendarGenerator->generate($schoolYear, $validated['academic_regime']);
            }

            if ($isCurrent) {
                $establishment = Establishment::query()
                    ->whereKey($establishment->id)
                    ->lockForUpdate()
                    ->firstOrFail();
                $establishment->schoolYears()
                    ->whereKeyNot($schoolYear->id)
                    ->update(['is_current' => false]);
            }

            $schoolYear->update([...$validated, 'is_current' => $isCurrent]);
        });

        return (new SchoolYearResource($schoolYear->refresh()))->response();
    }

    private function validateDateRange(?string $startDate, ?string $endDate): void
    {
        if ($startDate !== null && $endDate !== null && $endDate < $startDate) {
            throw ValidationException::withMessages([
                'end_date' => ['La date de fin doit être égale ou postérieure à la date de début.'],
            ]);
        }
    }
}
