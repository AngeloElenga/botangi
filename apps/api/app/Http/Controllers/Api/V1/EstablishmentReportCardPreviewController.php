<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AcademicGradingSchemeResource;
use App\Models\AcademicCourse;
use App\Models\AcademicEvaluation;
use App\Models\AcademicGradingScheme;
use App\Models\Establishment;
use App\Models\StudentEnrollment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EstablishmentReportCardPreviewController extends Controller
{
    public function classes(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate(['school_year_id' => ['required', 'integer']]);
        $schoolYear = $establishment->schoolYears()
            ->whereKey($validated['school_year_id'])
            ->firstOrFail();
        $classes = $establishment->classrooms()
            ->where('school_year_id', $schoolYear->getKey())
            ->with('academicStructureNode.parent.parent.parent.parent')
            ->get()
            ->sortBy('pedagogical_sort_key')
            ->values()
            ->map(fn ($classroom): array => [
                'id' => (string) $classroom->getKey(),
                'full_name' => $classroom->full_name,
            ]);

        return response()->json(['data' => $classes]);
    }

    public function __invoke(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'school_year_id' => ['required', 'integer'],
            'classroom_id' => ['required', 'integer'],
        ]);

        $schoolYear = $establishment->schoolYears()
            ->whereKey($validated['school_year_id'])
            ->firstOrFail();
        $classroom = $establishment->classrooms()
            ->whereKey($validated['classroom_id'])
            ->where('school_year_id', $schoolYear->getKey())
            ->with('academicStructureNode.parent.parent.parent.parent')
            ->firstOrFail();

        $enrollments = StudentEnrollment::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYear->getKey())
            ->where('classroom_id', $classroom->getKey())
            ->where('is_current', true)
            ->with('student')
            ->get()
            ->sortBy(fn (StudentEnrollment $enrollment): string => mb_strtolower(implode(' ', array_filter([
                $enrollment->student->last_name,
                $enrollment->student->post_name,
                $enrollment->student->first_name,
            ]))))
            ->values();
        $studentIds = $enrollments->pluck('student_id');

        $scheme = AcademicGradingScheme::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYear->getKey())
            ->where('is_active', true)
            ->with('periodCoefficients.academicPeriod.parent')
            ->first();
        $coefficients = $scheme?->periodCoefficients->keyBy('academic_period_id') ?? collect();

        $courseIds = AcademicCourse::query()
            ->where('is_active', true)
            ->where('academic_structure_node_id', $classroom->academic_structure_node_id)
            ->whereHas('academicStructureNode', fn (Builder $query) => $query->where('school_year_id', $schoolYear->getKey()))
            ->pluck('id');

        $evaluations = $establishment->academicEvaluations()
            ->where('school_year_id', $schoolYear->getKey())
            ->where('classroom_id', $classroom->getKey())
            ->where('status', AcademicEvaluation::STATUS_VALIDATED)
            ->whereIn('academic_course_id', $courseIds)
            ->with([
                'academicCourse',
                'academicPeriod.parent',
                'grades' => fn ($query) => $query->whereIn('student_id', $studentIds),
            ])
            ->orderBy('academic_course_id')
            ->orderBy('academic_period_id')
            ->orderBy('assessment_date')
            ->orderBy('id')
            ->get();

        $courses = AcademicCourse::query()
            ->whereIn('id', $courseIds)
            ->orderBy('label')
            ->orderBy('id')
            ->get();
        $evaluationsByCourseAndPeriod = $evaluations->groupBy(
            fn (AcademicEvaluation $evaluation): string => $evaluation->academic_course_id.'-'.$evaluation->academic_period_id,
        );
        $orderedCoefficients = $scheme?->periodCoefficients
            ->sortBy(fn ($coefficient): int => $coefficient->academicPeriod?->position ?? PHP_INT_MAX)
            ->values() ?? collect();
        $results = $enrollments->flatMap(function ($enrollment) use ($courses, $orderedCoefficients, $evaluationsByCourseAndPeriod, $scheme): array {
            return $courses->map(function ($course) use ($enrollment, $orderedCoefficients, $evaluationsByCourseAndPeriod, $scheme): array {
                $weightedTotal = 0.0;
                $coefficientTotal = 0.0;
                $periodsWithScores = 0;
                $completeWeightedPeriods = 0;
                $periodAverages = $orderedCoefficients->map(function ($periodCoefficient) use ($enrollment, $course, $evaluationsByCourseAndPeriod, $scheme, &$weightedTotal, &$coefficientTotal, &$periodsWithScores, &$completeWeightedPeriods): array {
                    $coefficient = (float) $periodCoefficient->coefficient;
                    $period = $periodCoefficient->academicPeriod;
                    $assessments = $evaluationsByCourseAndPeriod->get($course->getKey().'-'.$periodCoefficient->academic_period_id, collect());
                    $scoreTotal = 0.0;
                    $maximumTotal = 0.0;
                    $assessmentCount = 0;
                    $expectedAssessmentCount = $assessments->count();

                    foreach ($assessments as $assessment) {
                        $grade = $assessment->grades->firstWhere('student_id', $enrollment->student_id);
                        if ($grade?->score === null) {
                            continue;
                        }

                        $scoreTotal += (float) $grade->score;
                        $maximumTotal += (float) $assessment->max_score;
                        $assessmentCount++;
                    }

                    $average = $maximumTotal > 0 && $scheme !== null
                        ? round(($scoreTotal / $maximumTotal) * (float) $scheme->scale_maximum, 2)
                        : null;
                    $included = $coefficient > 0;

                    if ($included && $average !== null) {
                        $weightedTotal += $average * $coefficient;
                        $coefficientTotal += $coefficient;
                        $periodsWithScores++;
                    }
                    $periodIsComplete = $expectedAssessmentCount > 0 && $assessmentCount === $expectedAssessmentCount;
                    if ($included && $periodIsComplete) {
                        $completeWeightedPeriods++;
                    }

                    return [
                        'academic_period_id' => (string) $periodCoefficient->academic_period_id,
                        'label' => $period?->parent === null
                            ? ($period?->label ?? '')
                            : $period->parent->label.' › '.$period->label,
                        'coefficient' => $coefficient,
                        'score_total' => round($scoreTotal, 2),
                        'maximum_total' => round($maximumTotal, 2),
                        'average' => $average,
                        'assessment_count' => $assessmentCount,
                        'expected_assessment_count' => $expectedAssessmentCount,
                        'included' => $included,
                        'is_complete' => $periodIsComplete,
                    ];
                })->values();
                $weightedPeriodsCount = $orderedCoefficients->where('coefficient', '>', 0)->count();

                return [
                    'student_id' => (string) $enrollment->student_id,
                    'course_id' => (string) $course->getKey(),
                    'course_code' => $course->code,
                    'course_label' => $course->label,
                    'scale_maximum' => $scheme === null ? null : (float) $scheme->scale_maximum,
                    'periods' => $periodAverages,
                    'weighted_average' => $coefficientTotal > 0 ? round($weightedTotal / $coefficientTotal, 2) : null,
                    'weighted_periods_count' => $weightedPeriodsCount,
                    'periods_with_scores' => $periodsWithScores,
                    'complete_weighted_periods' => $completeWeightedPeriods,
                    'is_complete' => $weightedPeriodsCount > 0 && $completeWeightedPeriods === $weightedPeriodsCount,
                ];
            })->all();
        })->values();

        $records = $evaluations->flatMap(function (AcademicEvaluation $evaluation) use ($coefficients): array {
            $period = $evaluation->academicPeriod;
            $coefficient = $coefficients->get($period->getKey());
            $periodLabel = $period->parent === null
                ? $period->label
                : $period->parent->label.' › '.$period->label;

            return $evaluation->grades->map(fn ($grade): array => [
                'student_id' => (string) $grade->student_id,
                'evaluation_id' => (string) $evaluation->getKey(),
                'course_id' => (string) $evaluation->academic_course_id,
                'course_code' => $evaluation->academicCourse->code,
                'course_label' => $evaluation->academicCourse->label,
                'period_id' => (string) $evaluation->academic_period_id,
                'period_label' => $periodLabel,
                'period_coefficient' => $coefficient === null ? null : (float) $coefficient->coefficient,
                'evaluation_label' => $evaluation->label,
                'type_label' => $evaluation->type_label,
                'assessment_date' => $evaluation->assessment_date->format('Y-m-d'),
                'score' => $grade->score === null ? null : (float) $grade->score,
                'max_score' => (float) $evaluation->max_score,
            ])->all();
        })->values();

        return response()->json([
            'data' => [
                'school_year' => [
                    'id' => (string) $schoolYear->getKey(),
                    'label' => $schoolYear->label,
                ],
                'classroom' => [
                    'id' => (string) $classroom->getKey(),
                    'full_name' => $classroom->full_name,
                ],
                'grading_scheme' => $scheme === null
                    ? null
                    : (new AcademicGradingSchemeResource($scheme))->resolve($request),
                'students' => $enrollments->map(fn (StudentEnrollment $enrollment): array => [
                    'id' => (string) $enrollment->student->getKey(),
                    'name' => trim(implode(' ', array_filter([
                        $enrollment->student->last_name,
                        $enrollment->student->post_name,
                        $enrollment->student->first_name,
                    ]))),
                    'matricule' => $enrollment->student->matricule,
                ])->values(),
                'results' => $results,
                'records' => $records,
            ],
        ]);
    }
}
