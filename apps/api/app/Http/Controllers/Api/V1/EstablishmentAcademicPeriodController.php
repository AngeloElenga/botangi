<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AcademicPeriodResource;
use App\Models\AcademicPeriod;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Services\AcademicPeriodCalendarGenerator;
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
            $schoolYear->academicPeriods()->with('parent')->orderBy('position')->orderBy('id')->get(),
        );
    }

    public function generateStandard(Request $request, Establishment $establishment, AcademicPeriodCalendarGenerator $generator): JsonResponse
    {
        $validated = $request->validate([
            'school_year_id' => [
                'required',
                'integer',
                Rule::exists('school_years', 'id')->where(fn (QueryBuilder $query) => $query->where('establishment_id', $establishment->id)),
            ],
            'regime' => ['sometimes', Rule::in(['semestriel', 'trimestriel'])],
        ]);
        $schoolYear = $establishment->schoolYears()->findOrFail($validated['school_year_id']);
        $regime = $validated['regime'] ?? $schoolYear->academic_regime ?? 'semestriel';
        $result = $generator->generate($schoolYear, $regime);

        return response()->json([
            'data' => [
                'school_year_id' => (string) $schoolYear->getKey(),
                'regime' => $regime,
                ...$result,
            ],
        ]);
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
            'parent_id' => ['sometimes', 'nullable', 'integer'],
            'type' => ['sometimes', Rule::in(AcademicPeriod::TYPES)],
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
            $parentId = $validated['parent_id'] ?? null;
            $type = $validated['type'] ?? 'PERIODE';
            $this->validateParent($schoolYear, $parentId, $type);
            $this->validatePeriodRange($schoolYear, $validated['start_date'], $validated['end_date'], $parentId);

            return $schoolYear->academicPeriods()->create([
                ...$validated,
                'parent_id' => $parentId,
                'type' => $type,
                'label' => trim($validated['label']),
                'is_open' => true,
                'is_active' => true,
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
            'parent_id' => ['sometimes', 'nullable', 'integer'],
            'type' => ['sometimes', Rule::in(AcademicPeriod::TYPES)],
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
            $parentId = array_key_exists('parent_id', $validated) ? $validated['parent_id'] : $period->parent_id;
            $type = $validated['type'] ?? $period->type;
            $startDate = $validated['start_date'] ?? $period->start_date?->format('Y-m-d');
            $endDate = $validated['end_date'] ?? $period->end_date?->format('Y-m-d');

            $this->validateParent($schoolYear, $parentId, $type, $period);

            $datesChanged = array_key_exists('start_date', $validated) || array_key_exists('end_date', $validated);

            if ($datesChanged && ($startDate === null || $endDate === null)) {
                throw ValidationException::withMessages([
                    $startDate === null ? 'start_date' : 'end_date' => ['Les dates de d?but et de fin sont obligatoires.'],
                ]);
            }

            if ($startDate !== null && $endDate !== null) {
                $this->validatePeriodRange($schoolYear, $startDate, $endDate, $parentId, $period);
            }

            if ($period->children()->exists() && $type !== 'SEMESTRE') {
                throw ValidationException::withMessages([
                    'type' => ['Un élément parent contenant des périodes ne peut pas changer de type.'],
                ]);
            }

            if ($type === 'SEMESTRE') {
                $this->validateChildrenWithinParent($period, $startDate, $endDate);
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

            $validated['parent_id'] = $parentId;
            $validated['type'] = $type;

            $period->update($validated);

            if (($validated['is_open'] ?? null) === false && $type === 'SEMESTRE') {
                $this->closeChildren($period, $period->closure_type ?? 'manuelle');
            }
        });

        return (new AcademicPeriodResource($academicPeriod->refresh()))->response();
    }

    private function validateParent(SchoolYear $schoolYear, ?int $parentId, string $type, ?AcademicPeriod $period = null): void
    {
        if ($parentId === null) {
            return;
        }

        if ($period !== null && (int) $period->getKey() === $parentId) {
            throw ValidationException::withMessages([
                'parent_id' => ['Une période ne peut pas être son propre parent.'],
            ]);
        }

        $parent = $schoolYear->academicPeriods()->whereKey($parentId)->first();

        if (! $parent instanceof AcademicPeriod || $parent->type !== 'SEMESTRE' || $type === 'SEMESTRE' || $type === 'TRIMESTRE') {
            throw ValidationException::withMessages([
                'parent_id' => ['Choisissez un semestre de la même année scolaire comme parent.'],
            ]);
        }
    }

    private function validatePeriodRange(
        SchoolYear $schoolYear,
        string $startDate,
        string $endDate,
        ?int $parentId = null,
        ?AcademicPeriod $period = null,
    ): void {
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

        if ($parentId !== null) {
            $parent = $schoolYear->academicPeriods()->whereKey($parentId)->first();

            if ($parent?->start_date && $start->lt($parent->start_date->startOfDay())) {
                throw ValidationException::withMessages([
                    'start_date' => ['La période enfant doit commencer à la date de début de son semestre ou après.'],
                ]);
            }

            if ($parent?->end_date && $end->gt($parent->end_date->startOfDay())) {
                throw ValidationException::withMessages([
                    'end_date' => ['La période enfant doit se terminer à la date de fin de son semestre ou avant.'],
                ]);
            }
        }

        if ($period?->type === 'SEMESTRE' || $parentId === null) {
            $children = $period?->children()->get() ?? collect();

            foreach ($children as $child) {
                if (($child->start_date && $start->gt($child->start_date->startOfDay()))
                    || ($child->end_date && $end->lt($child->end_date->startOfDay()))) {
                    throw ValidationException::withMessages([
                        'start_date' => ['Les dates du semestre doivent englober les dates de toutes ses périodes enfants.'],
                    ]);
                }
            }
        }
    }

    private function validateChildrenWithinParent(AcademicPeriod $period, ?string $startDate, ?string $endDate): void
    {
        if ($startDate === null || $endDate === null) {
            return;
        }

        foreach ($period->children()->get() as $child) {
            if (($child->start_date && $child->start_date->lt(CarbonImmutable::parse($startDate)->startOfDay()))
                || ($child->end_date && $child->end_date->gt(CarbonImmutable::parse($endDate)->startOfDay()))) {
                throw ValidationException::withMessages([
                    'start_date' => ['Les dates du semestre doivent englober les dates de toutes ses périodes enfants.'],
                ]);
            }
        }
    }

    private function closeChildren(AcademicPeriod $period, string $closureType): void
    {
        $period->children()
            ->where('is_open', true)
            ->update([
                'is_open' => false,
                'closed_at' => now(),
                'closure_type' => $closureType,
            ]);

    }

    private function trimLabel(Request $request): void
    {
        if (is_string($request->input('label'))) {
            $request->merge(['label' => trim($request->input('label'))]);
        }
    }
}
