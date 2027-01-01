<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AcademicCourseResource;
use App\Models\AcademicCourse;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\StaffMember;
use App\Models\TeacherAssignment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentTeacherAssignmentController extends Controller
{
    public function courses(Establishment $establishment): AnonymousResourceCollection
    {
        $schoolYear = $establishment->schoolYears()->where('is_current', true)->first();

        if ($schoolYear === null) {
            return AcademicCourseResource::collection(collect());
        }

        return AcademicCourseResource::collection(
            AcademicCourse::query()
                ->where('is_active', true)
                ->whereHas('academicStructureNode', fn (Builder $query) => $query->where('school_year_id', $schoolYear->getKey()))
                ->with('academicStructureNode.parent.parent.parent')
                ->orderBy('academic_structure_node_id')
                ->orderBy('code')
                ->get(),
        );
    }

    public function index(Establishment $establishment): JsonResponse
    {
        $schoolYear = $establishment->schoolYears()->where('is_current', true)->first();

        if ($schoolYear === null) {
            return response()->json(['data' => []]);
        }

        $assignments = TeacherAssignment::query()
            ->where('establishment_id', $establishment->getKey())
            ->where('school_year_id', $schoolYear->getKey())
            ->with([
                'classroom.academicStructureNode.parent.parent.parent.parent',
                'academicCourse',
                'staffMember',
            ])
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get();

        return response()->json(['data' => $assignments->map(fn (TeacherAssignment $assignment): array => $this->payload($assignment))]);
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'classroom_id' => ['required', 'integer'],
            'academic_course_id' => ['required', 'integer'],
            'staff_member_id' => ['required', 'integer'],
            'day_of_week' => ['required', 'integer', 'between:1,7'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
        ]);

        $schoolYear = $establishment->schoolYears()->where('is_current', true)->firstOrFail();
        $classroom = $establishment->classrooms()
            ->where('school_year_id', $schoolYear->getKey())
            ->whereKey($validated['classroom_id'])
            ->first();
        if (! $classroom instanceof Classroom) {
            throw ValidationException::withMessages(['classroom_id' => ['Choisissez une classe de l’année scolaire active de cet établissement.']]);
        }

        $staff = $establishment->staffMembers()
            ->whereKey($validated['staff_member_id'])
            ->where('status', 'actif')
            ->whereHas('staffFunction', fn (Builder $query) => $query->where('category', 'enseignant')->where('is_active', true))
            ->first();
        if (! $staff instanceof StaffMember) {
            throw ValidationException::withMessages(['staff_member_id' => ['Choisissez un membre actif dont la fonction est Enseignant.']]);
        }

        $course = AcademicCourse::query()
            ->whereKey($validated['academic_course_id'])
            ->where('is_active', true)
            ->whereHas('academicStructureNode', fn (Builder $query) => $query
                ->where('school_year_id', $schoolYear->getKey())
                ->whereKey($classroom->academic_structure_node_id))
            ->first();
        if (! $course instanceof AcademicCourse) {
            throw ValidationException::withMessages(['academic_course_id' => ['Le cours doit être actif et rattaché au niveau pédagogique de cette classe.']]);
        }

        $assignment = DB::transaction(function () use ($establishment, $schoolYear, $classroom, $course, $staff, $validated): TeacherAssignment {
            $overlap = TeacherAssignment::query()
                ->where('establishment_id', $establishment->getKey())
                ->where('school_year_id', $schoolYear->getKey())
                ->where('day_of_week', $validated['day_of_week'])
                ->where('is_active', true)
                ->where('start_time', '<', $validated['end_time'])
                ->where('end_time', '>', $validated['start_time'])
                ->where(function (Builder $query) use ($staff, $classroom): void {
                    $query->where('staff_member_id', $staff->getKey())
                        ->orWhere('classroom_id', $classroom->getKey());
                })
                ->lockForUpdate()
                ->exists();

            if ($overlap) {
                throw ValidationException::withMessages([
                    'start_time' => ['Cet horaire chevauche déjà un cours pour cet enseignant ou cette classe.'],
                ]);
            }

            return TeacherAssignment::query()->create([
                'establishment_id' => $establishment->getKey(),
                'school_year_id' => $schoolYear->getKey(),
                'classroom_id' => $classroom->getKey(),
                'academic_course_id' => $course->getKey(),
                'staff_member_id' => $staff->getKey(),
                'day_of_week' => $validated['day_of_week'],
                'start_time' => $validated['start_time'],
                'end_time' => $validated['end_time'],
                'is_active' => true,
            ]);
        });

        return response()->json([
            'data' => $this->payload($assignment->load([
                'classroom.academicStructureNode.parent.parent.parent.parent',
                'academicCourse',
                'staffMember',
            ])),
        ], Response::HTTP_CREATED);
    }

    public function update(Request $request, Establishment $establishment, TeacherAssignment $assignment): JsonResponse
    {
        abort_unless((int) $assignment->establishment_id === (int) $establishment->getKey(), Response::HTTP_NOT_FOUND);

        $validated = $request->validate(['is_active' => ['required', 'boolean']]);
        $assignment->update(['is_active' => $validated['is_active']]);

        return response()->json([
            'data' => $this->payload($assignment->refresh()->load([
                'classroom.academicStructureNode.parent.parent.parent.parent',
                'academicCourse',
                'staffMember',
            ])),
        ]);
    }

    private function payload(TeacherAssignment $assignment): array
    {
        $classroom = $assignment->classroom;
        $teacher = $assignment->staffMember;

        return [
            'id' => (string) $assignment->getKey(),
            'school_year_id' => (string) $assignment->school_year_id,
            'classroom_id' => (string) $assignment->classroom_id,
            'class_name' => $classroom?->full_name ?? $classroom?->name ?? '',
            'academic_course_id' => (string) $assignment->academic_course_id,
            'course_name' => $assignment->academicCourse?->label ?? '',
            'staff_member_id' => (string) $assignment->staff_member_id,
            'teacher_name' => $teacher === null ? '' : trim($teacher->first_name.' '.$teacher->last_name),
            'day_of_week' => (int) $assignment->day_of_week,
            'start_time' => substr((string) $assignment->start_time, 0, 5),
            'end_time' => substr((string) $assignment->end_time, 0, 5),
            'is_active' => (bool) $assignment->is_active,
        ];
    }
}
