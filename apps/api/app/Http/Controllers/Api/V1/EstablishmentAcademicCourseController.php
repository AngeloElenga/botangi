<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AcademicCourseResource;
use App\Models\AcademicCourse;
use App\Models\AcademicStructureNode;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Models\TeacherAssignment;
use App\Services\TeacherAssignmentScope;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentAcademicCourseController extends Controller
{
    public function index(Request $request, Establishment $establishment): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'school_year_id' => ['sometimes', 'integer'],
        ]);

        $schoolYears = $establishment->schoolYears();
        $schoolYear = isset($validated['school_year_id'])
            ? $schoolYears->whereKey($validated['school_year_id'])->firstOrFail()
            : $schoolYears->where('is_current', true)->first();

        if (! $schoolYear instanceof SchoolYear) {
            return AcademicCourseResource::collection(collect());
        }

        $courses = AcademicCourse::query()
            ->whereHas('academicStructureNode', fn (EloquentBuilder $query) => $query->where('school_year_id', $schoolYear->id))
            ->with('academicStructureNode.parent.parent.parent')
            ->orderBy('academic_structure_node_id')
            ->orderBy('code');
        $staffMemberId = app(TeacherAssignmentScope::class)->restrictedStaffMemberId($request->user(), $establishment);
        if ($staffMemberId === 0) {
            $courses->whereRaw('1 = 0');
        } elseif ($staffMemberId !== null) {
            $courses->whereIn('id', TeacherAssignment::query()
                ->where('establishment_id', $establishment->getKey())
                ->where('school_year_id', $schoolYear->getKey())
                ->where('staff_member_id', $staffMemberId)
                ->where('is_active', true)
                ->select('academic_course_id'));
        }

        return AcademicCourseResource::collection($courses->get());
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'school_year_id' => ['required', 'integer'],
            'academic_structure_node_id' => ['required', 'integer'],
            'code' => ['prohibited'],
            'label' => ['required', 'string', 'max:160'],
            'activity_type' => ['nullable', 'string', 'max:64'],
        ]);

        $course = DB::transaction(function () use ($establishment, $validated): AcademicCourse {
            $schoolYear = $establishment->schoolYears()
                ->whereKey($validated['school_year_id'])
                ->lockForUpdate()
                ->firstOrFail();
            $structureNode = $this->activeTerminalLevel($schoolYear, $validated['academic_structure_node_id']);
            $code = $this->generateCourseCode($structureNode, $validated['label']);

            return $structureNode->academicCourses()->create([
                'code' => $code,
                'label' => trim($validated['label']),
                'activity_type' => $this->normalizeActivityType($validated['activity_type'] ?? null),
                'is_active' => true,
            ]);
        });

        return (new AcademicCourseResource($course->load('academicStructureNode.parent.parent.parent')))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function update(Request $request, Establishment $establishment, AcademicCourse $academicCourse): JsonResponse
    {
        abort_unless(
            $academicCourse->academicStructureNode()
                ->whereHas('schoolYear', fn (EloquentBuilder $query) => $query->where('establishment_id', $establishment->id))
                ->exists(),
            Response::HTTP_NOT_FOUND,
        );

        $validated = $request->validate([
            'code' => ['prohibited'],
            'label' => ['sometimes', 'required', 'string', 'max:160'],
            'activity_type' => ['sometimes', 'nullable', 'string', 'max:64'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if ($validated === []) {
            throw ValidationException::withMessages([
                'academic_course' => ['Au moins un champ doit être modifié.'],
            ]);
        }

        if (array_key_exists('label', $validated)) {
            $validated['label'] = trim($validated['label']);
        }
        if (array_key_exists('activity_type', $validated)) {
            $validated['activity_type'] = $this->normalizeActivityType($validated['activity_type']);
        }

        $academicCourse->update($validated);

        return (new AcademicCourseResource($academicCourse->refresh()->load('academicStructureNode.parent.parent.parent')))->response();
    }

    private function activeTerminalLevel(SchoolYear $schoolYear, int $nodeId): AcademicStructureNode
    {
        $structureNode = $schoolYear->structureNodes()
            ->whereKey($nodeId)
            ->where('kind', 'niveau')
            ->where('is_active', true)
            ->first();

        if (
            ! $structureNode instanceof AcademicStructureNode
            || $structureNode->children()->where('school_year_id', $schoolYear->id)->where('is_active', true)->exists()
            || ! $this->hasOnlyActiveAncestors($schoolYear, $structureNode)
        ) {
            throw ValidationException::withMessages([
                'academic_structure_node_id' => ['Choisissez un niveau actif de cette année, sans sous-élément actif.'],
            ]);
        }

        return $structureNode;
    }

    private function hasOnlyActiveAncestors(SchoolYear $schoolYear, AcademicStructureNode $node): bool
    {
        $parentId = $node->parent_id;
        $visitedParentIds = [];

        while ($parentId !== null) {
            if (isset($visitedParentIds[$parentId])) {
                return false;
            }

            $visitedParentIds[$parentId] = true;
            $parent = $schoolYear->structureNodes()->whereKey($parentId)->first();

            if (! $parent instanceof AcademicStructureNode || ! $parent->is_active) {
                return false;
            }

            $parentId = $parent->parent_id;
        }

        return true;
    }

    private function generateCourseCode(AcademicStructureNode $node, string $label): string
    {
        $words = preg_split('/[^A-Z0-9]+/', Str::upper(Str::ascii($label)), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $words = array_values(array_filter($words, fn (string $word): bool => ! in_array($word, ['DE', 'DES', 'DU', 'LA', 'LE', 'LES', 'ET'], true)));
        $prefix = count($words) > 1
            ? implode('', array_map(fn (string $word): string => substr($word, 0, 1), array_slice($words, 0, 4)))
            : substr($words[0] ?? 'COURS', 0, 3);
        $prefix = $prefix !== '' ? $prefix : 'COU';

        for ($sequence = 1; ; $sequence++) {
            $code = sprintf('%s-%03d', $prefix, $sequence);

            if (! $node->academicCourses()->whereRaw('LOWER(code) = ?', [mb_strtolower($code)])->exists()) {
                return $code;
            }
        }
    }

    private function normalizeActivityType(?string $activityType): ?string
    {
        $normalized = trim((string) $activityType);

        return $normalized === '' ? null : $normalized;
    }
}
