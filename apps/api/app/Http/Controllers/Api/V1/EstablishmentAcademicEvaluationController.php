<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AcademicEvaluationResource;
use App\Models\AcademicCourse;
use App\Models\AcademicEvaluation;
use App\Models\AcademicGrade;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\StudentEnrollment;
use App\Services\TeacherAssignmentScope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentAcademicEvaluationController extends Controller
{
    public function index(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate(['school_year_id' => ['sometimes', 'integer']]);
        $schoolYearQuery = $establishment->schoolYears();
        $schoolYear = isset($validated['school_year_id'])
            ? $schoolYearQuery->whereKey($validated['school_year_id'])->firstOrFail()
            : $schoolYearQuery->where('is_current', true)->first();

        if (! $schoolYear instanceof SchoolYear) {
            return response()->json(['data' => []]);
        }

        $evaluationQuery = $this->evaluationsFor($establishment)->where('school_year_id', $schoolYear->id);
        $staffMemberId = app(TeacherAssignmentScope::class)->restrictedStaffMemberId($request->user(), $establishment);
        if ($staffMemberId === 0) {
            $evaluationQuery->whereRaw('1 = 0');
        } elseif ($staffMemberId !== null) {
            $evaluationQuery->whereExists(function (QueryBuilder $query) use ($staffMemberId): void {
                $query->selectRaw('1')
                    ->from('teacher_assignments')
                    ->whereColumn('teacher_assignments.establishment_id', 'academic_evaluations.establishment_id')
                    ->whereColumn('teacher_assignments.school_year_id', 'academic_evaluations.school_year_id')
                    ->whereColumn('teacher_assignments.classroom_id', 'academic_evaluations.classroom_id')
                    ->whereColumn('teacher_assignments.academic_course_id', 'academic_evaluations.academic_course_id')
                    ->where('teacher_assignments.staff_member_id', $staffMemberId)
                    ->where('teacher_assignments.is_active', true);
            });
        }
        $evaluations = $evaluationQuery
            ->orderByDesc('assessment_date')
            ->orderByDesc('id')
            ->get();

        $studentCounts = StudentEnrollment::query()
            ->where('establishment_id', $establishment->id)
            ->where('school_year_id', $schoolYear->id)
            ->selectRaw('classroom_id, COUNT(*) as aggregate')
            ->groupBy('classroom_id')
            ->pluck('aggregate', 'classroom_id');

        $this->addStudentCounts($evaluations, $studentCounts);

        return AcademicEvaluationResource::collection($evaluations)->response();
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'classroom_id' => ['required', 'integer'],
            'academic_course_id' => ['required', 'integer'],
            'academic_period_id' => ['required', 'integer'],
            'type_label' => ['required', 'string', 'max:120'],
            'label' => ['required', 'string', 'max:160'],
            'max_score' => ['required', 'numeric', 'gt:0', 'decimal:0,2'],
            'assessment_date' => ['required', 'date'],
        ]);

        $evaluation = DB::transaction(function () use ($request, $establishment, $validated): AcademicEvaluation {
            $classroom = $establishment->classrooms()
                ->whereKey($validated['classroom_id'])
                ->lockForUpdate()
                ->firstOrFail();
            $schoolYear = $establishment->schoolYears()->whereKey($classroom->school_year_id)->firstOrFail();
            $course = AcademicCourse::query()
                ->whereKey($validated['academic_course_id'])
                ->where('is_active', true)
                ->whereHas('academicStructureNode', fn (Builder $query) => $query
                    ->where('school_year_id', $schoolYear->id)
                    ->whereKey($classroom->academic_structure_node_id))
                ->first();

            if (! $course instanceof AcademicCourse) {
                throw ValidationException::withMessages([
                    'academic_course_id' => ['Choisissez un cours actif rattaché au niveau pédagogique de cette classe.'],
                ]);
            }
            $this->assertTeacherAssignment($request, $establishment, $schoolYear->id, $classroom->id, $course->id);

            $period = $schoolYear->academicPeriods()->whereKey($validated['academic_period_id'])->first();
            if ($period === null || ! $period->is_active || ! $period->is_open) {
                throw ValidationException::withMessages([
                    'academic_period_id' => ['Choisissez une période active et ouverte de l’année scolaire de cette classe.'],
                ]);
            }

            return $establishment->academicEvaluations()->create([
                'school_year_id' => $schoolYear->id,
                'classroom_id' => $classroom->id,
                'academic_course_id' => $course->id,
                'academic_period_id' => $period->id,
                'created_by_user_id' => $request->user()?->getKey(),
                'type_label' => trim($validated['type_label']),
                'label' => trim($validated['label']),
                'max_score' => $validated['max_score'],
                'assessment_date' => $validated['assessment_date'],
                'status' => AcademicEvaluation::STATUS_DRAFT,
            ]);
        });

        $evaluation = $this->evaluationsFor($establishment)->whereKey($evaluation->id)->firstOrFail();
        $evaluation->setAttribute('student_count', $this->enrollmentsFor($establishment, $evaluation)->count());

        return (new AcademicEvaluationResource($evaluation))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function gradeSheet(Request $request, Establishment $establishment, int $evaluation): JsonResponse
    {
        $academicEvaluation = $this->evaluationsFor($establishment)->whereKey($evaluation)->firstOrFail();
        $this->assertTeacherAssignment($request, $establishment, $academicEvaluation->school_year_id, $academicEvaluation->classroom_id, $academicEvaluation->academic_course_id);
        $enrollments = $this->enrollmentsFor($establishment, $academicEvaluation)
            ->with('student')
            ->get()
            ->sortBy(fn (StudentEnrollment $enrollment): string => mb_strtolower(implode(' ', array_filter([
                $enrollment->student->last_name,
                $enrollment->student->post_name,
                $enrollment->student->first_name,
            ]))))
            ->values();
        $academicEvaluation->setAttribute('student_count', $enrollments->count());
        $grades = $academicEvaluation->grades()->get()->keyBy('student_id');

        return response()->json([
            'data' => [
                'evaluation' => (new AcademicEvaluationResource($academicEvaluation))->resolve(),
                'rows' => $enrollments->map(function (StudentEnrollment $enrollment) use ($grades): array {
                    $student = $enrollment->student;
                    $grade = $grades->get($student->id);

                    return [
                        'student_id' => (string) $student->id,
                        'name' => trim(implode(' ', array_filter([$student->last_name, $student->post_name, $student->first_name]))),
                        'matricule' => $student->matricule,
                        'score' => $grade?->score === null ? null : (float) $grade->score,
                    ];
                })->values(),
            ],
        ]);
    }

    public function saveGrades(Request $request, Establishment $establishment, int $evaluation): JsonResponse
    {
        $validated = $request->validate([
            'scores' => ['required', 'array', 'min:1'],
            'scores.*.student_id' => ['required', 'integer', 'distinct'],
            'scores.*.score' => ['present', 'nullable', 'numeric', 'min:0', 'decimal:0,2'],
        ]);

        $academicEvaluation = DB::transaction(function () use ($request, $establishment, $evaluation, $validated): AcademicEvaluation {
            $academicEvaluation = $establishment->academicEvaluations()
                ->whereKey($evaluation)
                ->lockForUpdate()
                ->firstOrFail();

            $this->assertTeacherAssignment($request, $establishment, $academicEvaluation->school_year_id, $academicEvaluation->classroom_id, $academicEvaluation->academic_course_id);

            if ($academicEvaluation->status === AcademicEvaluation::STATUS_VALIDATED) {
                abort(Response::HTTP_CONFLICT, 'Cette évaluation est validée; ses notes sont verrouillées.');
            }

            $scores = collect($validated['scores']);
            $studentIds = $scores->pluck('student_id')->map(fn (int $id): int => $id)->all();
            $enrolledStudentIds = $this->enrollmentsFor($establishment, $academicEvaluation)
                ->whereIn('student_id', $studentIds)
                ->pluck('student_id');

            if ($enrolledStudentIds->count() !== count($studentIds)) {
                throw ValidationException::withMessages([
                    'scores' => ['Chaque élève noté doit être inscrit dans la classe et l’année de cette évaluation.'],
                ]);
            }

            foreach ($scores as $score) {
                if ($score['score'] !== null && (float) $score['score'] > (float) $academicEvaluation->max_score) {
                    throw ValidationException::withMessages([
                        'scores' => ["Chaque note doit être comprise entre 0 et {$academicEvaluation->max_score}."],
                    ]);
                }
            }

            foreach ($scores as $score) {
                AcademicGrade::query()->updateOrCreate(
                    [
                        'academic_evaluation_id' => $academicEvaluation->id,
                        'student_id' => $score['student_id'],
                    ],
                    [
                        'recorded_by_user_id' => $request->user()?->getKey(),
                        'score' => $score['score'],
                    ],
                );
            }

            return $academicEvaluation;
        });

        return response()->json([
            'data' => [
                'evaluation_id' => (string) $academicEvaluation->id,
                'saved_count' => count($validated['scores']),
            ],
        ]);
    }

    public function validateEvaluation(Request $request, Establishment $establishment, int $evaluation): JsonResponse
    {
        $academicEvaluation = DB::transaction(function () use ($request, $establishment, $evaluation): AcademicEvaluation {
            $academicEvaluation = $establishment->academicEvaluations()
                ->whereKey($evaluation)
                ->lockForUpdate()
                ->firstOrFail();

            $this->assertTeacherAssignment($request, $establishment, $academicEvaluation->school_year_id, $academicEvaluation->classroom_id, $academicEvaluation->academic_course_id);

            if ($academicEvaluation->status === AcademicEvaluation::STATUS_VALIDATED) {
                return $academicEvaluation;
            }

            $enrolledStudentIds = $this->enrollmentsFor($establishment, $academicEvaluation)->pluck('student_id');
            if ($enrolledStudentIds->isEmpty()) {
                throw ValidationException::withMessages([
                    'scores' => ['Aucun élève n’est inscrit dans cette classe pour cette année scolaire.'],
                ]);
            }

            $gradedStudentIds = $academicEvaluation->grades()
                ->whereNotNull('score')
                ->pluck('student_id');
            if ($enrolledStudentIds->diff($gradedStudentIds)->isNotEmpty()) {
                throw ValidationException::withMessages([
                    'scores' => ['Saisissez une note pour chaque élève inscrit avant de valider l’évaluation.'],
                ]);
            }

            $academicEvaluation->update([
                'status' => AcademicEvaluation::STATUS_VALIDATED,
                'validated_by_user_id' => $request->user()?->getKey(),
                'validated_at' => now(),
            ]);

            return $academicEvaluation->refresh();
        });

        return response()->json(['data' => ['id' => (string) $academicEvaluation->id, 'status' => $academicEvaluation->status]]);
    }

    /** @return HasMany<AcademicEvaluation, Establishment> */
    private function evaluationsFor(Establishment $establishment): HasMany
    {
        return $establishment->academicEvaluations()
            ->with([
                'classroom.academicStructureNode.parent.parent.parent.parent',
                'academicCourse',
                'academicPeriod',
            ])
            ->withCount(['grades as graded_count' => fn (Builder $query) => $query->whereNotNull('score')])
            ->withAvg(['grades as average_score' => fn (Builder $query) => $query->whereNotNull('score')], 'score');
    }

    /** @return HasMany<StudentEnrollment, Classroom> */
    private function enrollmentsFor(Establishment $establishment, AcademicEvaluation $evaluation): HasMany
    {
        return $evaluation->classroom->studentEnrollments()
            ->where('establishment_id', $establishment->id)
            ->where('school_year_id', $evaluation->school_year_id);
    }

    /** @param Collection<int, AcademicEvaluation> $evaluations @param Collection<int|string, int|string> $studentCounts */
    private function addStudentCounts(Collection $evaluations, Collection $studentCounts): void
    {
        foreach ($evaluations as $evaluation) {
            $evaluation->setAttribute('student_count', (int) ($studentCounts->get($evaluation->classroom_id) ?? 0));
        }
    }

    private function assertTeacherAssignment(Request $request, Establishment $establishment, int $schoolYearId, int $classroomId, int $courseId): void
    {
        abort_unless(
            app(TeacherAssignmentScope::class)->allows($request->user(), $establishment, $schoolYearId, $classroomId, $courseId),
            Response::HTTP_FORBIDDEN,
            'Votre rôle enseignant ne permet pas d’accéder à cette classe ou à ce cours.',
        );
    }
}
