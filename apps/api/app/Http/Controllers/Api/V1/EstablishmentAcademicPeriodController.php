<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AcademicPeriodResource;
use App\Models\AcademicPeriod;
use App\Models\Establishment;
use App\Models\SchoolYear;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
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
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
        ]);

        $period = DB::transaction(function () use ($establishment, $validated): AcademicPeriod {
            $schoolYear = $establishment->schoolYears()
                ->whereKey($validated['school_year_id'])
                ->lockForUpdate()
                ->firstOrFail();
            $this->validatePeriodRange($schoolYear, $validated['start_date'], $validated['end_date']);

            return $schoolYear->academicPeriods()->create([
                ...$validated,
                'label' => trim($validated['label']),
                'is_open' => true,
            ]);
        });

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
            'start_date' => ['sometimes', 'required', 'date'],
            'end_date' => ['sometimes', 'required', 'date'],
        ]);

        if ($validated === []) {
            throw ValidationException::withMessages([
                'academic_period' => ['Au moins un champ doit être modifié.'],
            ]);
        }

        DB::transaction(function () use ($establishment, $academicPeriod, $validated): void {
            $schoolYear = $establishment->schoolYears()
                ->whereKey($academicPeriod->school_year_id)
                ->lockForUpdate()
                ->firstOrFail();
            $period = $schoolYear->academicPeriods()
                ->whereKey($academicPeriod->id)
                ->lockForUpdate()
                ->firstOrFail();
            $startDate = $validated['start_date'] ?? $period->start_date?->format('Y-m-d');
            $endDate = $validated['end_date'] ?? $period->end_date?->format('Y-m-d');

            $datesChanged = array_key_exists('start_date', $validated) || array_key_exists('end_date', $validated);

            if ($datesChanged && ($startDate === null || $endDate === null)) {
                throw ValidationException::withMessages([
                    $startDate === null ? 'start_date' : 'end_date' => ['Les dates de d?but et de fin sont obligatoires.'],
                ]);
            }

            if ($startDate !== null && $endDate !== null) {
                $this->validatePeriodRange($schoolYear, $startDate, $endDate);
            }

            if ($datesChanged && (
                $period->start_date?->format('Y-m-d') !== $startDate
                || $period->end_date?->format('Y-m-d') !== $endDate
            )) {
                $validated['closing_notice_sent_at'] = null;
            }

            if (($validated['is_open'] ?? null) === true && $endDate !== null && $endDate <= CarbonImmutable::today($establishment->timezone ?: config('app.timezone'))->toDateString()) {
                throw ValidationException::withMessages([
                    'is_open' => ['Une période dont la date de fin est passée ne peut pas être rouverte.'],
                ]);
            }

            if (($validated['is_open'] ?? null) === false) {
                $validated['closed_at'] = $period->closed_at ?? now();
                $validated['closure_type'] = 'manuelle';
            } elseif (($validated['is_open'] ?? null) === true) {
                $validated['closed_at'] = null;
                $validated['closure_type'] = null;
            }

            if (array_key_exists('label', $validated)) {
                $validated['label'] = trim($validated['label']);
            }

            $period->update($validated);
        });

        return (new AcademicPeriodResource($academicPeriod->refresh()))->response();
    }

    private function validatePeriodRange(SchoolYear $schoolYear, string $startDate, string $endDate): void
    {
        $start = CarbonImmutable::parse($startDate)->startOfDay();
        $end = CarbonImmutable::parse($endDate)->startOfDay();

        if ($end->lt($start)) {
            throw ValidationException::withMessages([
                'end_date' => ['La date de fin doit être égale ou postérieure à la date de début.'],
            ]);
        }

        if (($schoolYear->start_date && $start->lt($schoolYear->start_date->startOfDay()))
            || ($schoolYear->end_date && $end->gt($schoolYear->end_date->startOfDay()))) {
            throw ValidationException::withMessages([
                'start_date' => ['Les dates de la période doivent rester dans les limites de l’année scolaire.'],
            ]);
        }

    }

    private function trimLabel(Request $request): void
    {
        if (is_string($request->input('label'))) {
            $request->merge(['label' => trim($request->input('label'))]);
        }
    }
}
