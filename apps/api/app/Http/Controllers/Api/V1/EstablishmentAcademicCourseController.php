<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AcademicCourseResource;
use App\Models\AcademicCourse;
use App\Models\AcademicStructureNode;
use App\Models\Establishment;
use App\Models\SchoolYear;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;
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

        return AcademicCourseResource::collection(
            AcademicCourse::query()
                ->whereHas('academicStructureNode', fn (EloquentBuilder $query) => $query->where('school_year_id', $schoolYear->id))
                ->with('academicStructureNode.parent.parent.parent')
                ->orderBy('academic_structure_node_id')
                ->orderBy('code')
                ->get(),
        );
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $request->merge(['code' => mb_strtoupper(trim((string) $request->input('code')))]);
        $validated = $request->validate([
            'school_year_id' => ['required', 'integer'],
            'academic_structure_node_id' => ['required', 'integer'],
            'code' => ['required', 'string', 'max:32', 'regex:/^[A-Z0-9._-]+$/'],
            'label' => ['required', 'string', 'max:160'],
            'activity_type' => ['nullable', 'string', 'max:64'],
        ]);

        $schoolYear = $establishment->schoolYears()->whereKey($validated['school_year_id'])->firstOrFail();
        $structureNode = $this->activeTerminalLevel($schoolYear, $validated['academic_structure_node_id']);
        $this->validateUniqueCode($structureNode, $validated['code']);

        $course = $structureNode->academicCourses()->create([
            'code' => $validated['code'],
            'label' => trim($validated['label']),
            'activity_type' => $this->normalizeActivityType($validated['activity_type'] ?? null),
            'is_active' => true,
        ]);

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

        if (! $request->has('code')) {
            $request->merge(['code' => $academicCourse->code]);
        }
        if ($request->has('code')) {
            $request->merge(['code' => mb_strtoupper(trim((string) $request->input('code')))]);
        }

        $validated = $request->validate([
            'code' => [
                'sometimes', 'required', 'string', 'max:32', 'regex:/^[A-Z0-9._-]+$/',
                Rule::unique('academic_courses', 'code')
                    ->ignore($academicCourse->id)
                    ->where(fn (QueryBuilder $query) => $query->where('academic_structure_node_id', $academicCourse->academic_structure_node_id)),
            ],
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

    private function validateUniqueCode(AcademicStructureNode $node, string $code): void
    {
        if ($node->academicCourses()->whereRaw('LOWER(code) = ?', [mb_strtolower($code)])->exists()) {
            throw ValidationException::withMessages([
                'code' => ['Ce code est déjà utilisé pour ce niveau et cette année scolaire.'],
            ]);
        }
    }

    private function normalizeActivityType(?string $activityType): ?string
    {
        $normalized = trim((string) $activityType);

        return $normalized === '' ? null : $normalized;
    }
}
