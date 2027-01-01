<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AcademicGradingSchemeResource;
use App\Models\AcademicGradingScheme;
use App\Models\AcademicPeriod;
use App\Models\Establishment;
use App\Models\SchoolYear;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentAcademicGradingSchemeController extends Controller
{
    public function show(Request $request, Establishment $establishment): JsonResponse|AcademicGradingSchemeResource
    {
        $validated = $request->validate(['school_year_id' => ['sometimes', 'integer']]);
        $schoolYear = isset($validated['school_year_id'])
            ? $establishment->schoolYears()->whereKey($validated['school_year_id'])->firstOrFail()
            : $establishment->schoolYears()->where('is_current', true)->first();

        if (! $schoolYear instanceof SchoolYear) {
            return response()->json(['data' => null]);
        }

        $scheme = AcademicGradingScheme::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYear->getKey())
            ->where('is_active', true)
            ->with('periodCoefficients.academicPeriod')
            ->first();

        return $scheme === null
            ? response()->json(['data' => null])
            : new AcademicGradingSchemeResource($scheme);
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'school_year_id' => ['required', 'integer'],
            'scale_maximum' => ['required', 'numeric', 'gt:0', 'max:999999.99', 'decimal:0,2'],
            'pass_mark' => ['nullable', 'numeric', 'min:0', 'max:999999.99', 'decimal:0,2'],
            'source_reference' => ['required', 'string', 'min:3', 'max:255'],
            'period_coefficients' => ['required', 'array', 'min:1'],
            'period_coefficients.*.academic_period_id' => ['required', 'integer', 'distinct'],
            'period_coefficients.*.coefficient' => ['required', 'numeric', 'min:0', 'max:9999.99', 'decimal:0,2'],
        ]);

        if (isset($validated['pass_mark']) && (float) $validated['pass_mark'] > (float) $validated['scale_maximum']) {
            throw ValidationException::withMessages([
                'pass_mark' => ['Le seuil ne peut pas dépasser le maximum du barème.'],
            ]);
        }

        $coefficients = collect($validated['period_coefficients']);
        if (! $coefficients->contains(fn (array $coefficient): bool => (float) $coefficient['coefficient'] > 0)) {
            throw ValidationException::withMessages([
                'period_coefficients' => ['Au moins une période doit avoir un coefficient supérieur à zéro.'],
            ]);
        }

        $scheme = DB::transaction(function () use ($request, $establishment, $validated, $coefficients): AcademicGradingScheme {
            $schoolYear = $establishment->schoolYears()
                ->whereKey($validated['school_year_id'])
                ->lockForUpdate()
                ->firstOrFail();

            $activeLeafPeriodIds = $schoolYear->academicPeriods()
                ->where('is_active', true)
                ->whereIn('type', AcademicPeriod::TYPES)
                ->whereDoesntHave('children', fn (Builder $query) => $query->where('is_active', true))
                ->pluck('id')
                ->map(fn (mixed $id): int => (int) $id)
                ->sort()
                ->values();
            $submittedPeriodIds = $coefficients
                ->pluck('academic_period_id')
                ->map(fn (mixed $id): int => (int) $id)
                ->sort()
                ->values();

            if ($activeLeafPeriodIds->all() !== $submittedPeriodIds->all()) {
                throw ValidationException::withMessages([
                    'period_coefficients' => ['Définissez un coefficient pour chaque période active de l’année; utilisez zéro pour une période sans effet.'],
                ]);
            }

            $previousVersion = AcademicGradingScheme::query()
                ->where('school_year_id', $schoolYear->getKey())
                ->max('version') ?? 0;
            AcademicGradingScheme::query()
                ->where('school_year_id', $schoolYear->getKey())
                ->where('is_active', true)
                ->update(['is_active' => false]);

            $scheme = AcademicGradingScheme::query()->create([
                'establishment_id' => $establishment->getKey(),
                'school_year_id' => $schoolYear->getKey(),
                'version' => $previousVersion + 1,
                'scale_maximum' => $validated['scale_maximum'],
                'pass_mark' => $validated['pass_mark'] ?? null,
                'source_reference' => trim($validated['source_reference']),
                'is_active' => true,
                'created_by_user_id' => $request->user()?->getAuthIdentifier(),
            ]);

            foreach ($coefficients as $coefficient) {
                $scheme->periodCoefficients()->create([
                    'academic_period_id' => $coefficient['academic_period_id'],
                    'coefficient' => $coefficient['coefficient'],
                ]);
            }

            return $scheme;
        }, 3);

        return (new AcademicGradingSchemeResource($scheme->load('periodCoefficients.academicPeriod')))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }
}
