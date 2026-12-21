<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\ClassroomResource;
use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Services\ClassroomGenerator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class ClassroomController extends Controller
{
    public function index(Request $request, Establishment $establishment): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'school_year_id' => ['sometimes', 'integer', 'exists:school_years,id'],
        ]);

        $schoolYears = $establishment->schoolYears();
        $schoolYear = isset($validated['school_year_id'])
            ? $schoolYears->whereKey($validated['school_year_id'])->firstOrFail()
            : $schoolYears->where('is_current', true)->first();

        if ($schoolYear === null) {
            return ClassroomResource::collection(collect());
        }

        $classrooms = $schoolYear->classrooms()
            ->with(['academicStructureNode.parent.parent.parent.parent', 'classTeacher'])
            ->withCount(['studentEnrollments as student_count' => function (Builder $query): void {
                $query->where('is_current', true)
                    ->whereHas('student', fn (Builder $studentQuery) => $studentQuery->where('status', 'actif'));
            }])
            ->get()
            ->sortBy(fn (Classroom $classroom): string => $classroom->pedagogical_sort_key)
            ->values();

        return ClassroomResource::collection($classrooms);
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'school_year_id' => ['required', 'integer', 'exists:school_years,id'],
            'academic_structure_node_id' => ['required', 'integer', 'exists:academic_structure_nodes,id'],
            'name' => ['sometimes', 'nullable', 'string', 'max:120'],
            'division' => ['sometimes', 'nullable', 'string', 'max:16'],
            'capacity' => ['sometimes', 'integer', 'min:1'],
            'class_teacher_id' => ['sometimes', 'nullable', 'integer', 'exists:staff_members,id'],
        ]);

        $schoolYear = $establishment->schoolYears()
            ->whereKey($validated['school_year_id'])
            ->firstOrFail();
        $structureNode = $schoolYear->structureNodes()
            ->whereKey($validated['academic_structure_node_id'])
            ->where('is_active', true)
            ->first();

        if (! $structureNode instanceof AcademicStructureNode) {
            throw ValidationException::withMessages([
                'academic_structure_node_id' => ['Choisissez un élément actif de la structure de cette année scolaire.'],
            ]);
        }

        if (
            $structureNode->kind !== 'niveau'
            || $structureNode->children()->where('school_year_id', $schoolYear->id)->where('is_active', true)->exists()
            || ! $this->hasOnlyActiveAncestors($schoolYear, $structureNode)
        ) {
            throw ValidationException::withMessages([
                'academic_structure_node_id' => ['Choisissez un niveau de classe actif sans sous-élément, rattaché à des éléments parents actifs.'],
            ]);
        }

        $division = array_key_exists('division', $validated)
            ? $this->normalizeDivision($validated['division'])
            : $this->divisionFromLegacyName($validated['name'] ?? null);
        if (array_key_exists('division', $validated)) {
            $name = trim($structureNode->label.($division === null ? '' : ' '.$division));
        } else {
            $name = trim((string) ($validated['name'] ?? $structureNode->label));
            if ($name === '') {
                $name = $structureNode->label;
            }
        }

        if (isset($validated['class_teacher_id'])) {
            $this->assertClassTeacherBelongsToEstablishment($establishment, (int) $validated['class_teacher_id']);
        }

        $duplicateExists = $this->hasDuplicate($schoolYear, $structureNode->id, $division);

        if ($duplicateExists) {
            throw ValidationException::withMessages([
                (array_key_exists('division', $validated) ? 'division' : 'name') => ['Une classe portant ce nom existe déjà pour cet élément pédagogique.'],
            ]);
        }

        $classroom = DB::transaction(function () use ($establishment, $schoolYear, $structureNode, $name, $division, $validated): Classroom {
            $lockedYear = SchoolYear::query()->whereKey($schoolYear->id)->lockForUpdate()->firstOrFail();
            if ($this->hasDuplicate($lockedYear, $structureNode->id, $division)) {
                throw ValidationException::withMessages([
                    (array_key_exists('division', $validated) ? 'division' : 'name') => ['Une classe portant ce nom existe déjà pour cet élément pédagogique.'],
                ]);
            }

            return Classroom::query()->create([
                'establishment_id' => $establishment->id,
                'school_year_id' => $schoolYear->id,
                'academic_structure_node_id' => $structureNode->id,
                'name' => $name,
                'division' => $division,
                'class_teacher_id' => $validated['class_teacher_id'] ?? null,
                'capacity' => $validated['capacity'] ?? 45,
            ]);
        });

        $classroom->load(['academicStructureNode.parent.parent.parent.parent', 'classTeacher'])
            ->loadCount(['studentEnrollments as student_count' => fn (Builder $query) => $query->where('is_current', true)->whereHas('student', fn (Builder $studentQuery) => $studentQuery->where('status', 'actif'))]);

        return (new ClassroomResource($classroom))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function update(Request $request, Establishment $establishment, Classroom $classroom): JsonResponse
    {
        abort_unless((string) $classroom->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $validated = $request->validate([
            'academic_structure_node_id' => ['sometimes', 'required', 'integer', 'exists:academic_structure_nodes,id'],
            'division' => ['sometimes', 'nullable', 'string', 'max:16'],
            'capacity' => ['sometimes', 'required', 'integer', 'min:1'],
            'class_teacher_id' => ['sometimes', 'nullable', 'integer', 'exists:staff_members,id'],
        ]);

        if ($validated === []) {
            throw ValidationException::withMessages([
                'classroom' => ['Au moins un champ doit être modifié.'],
            ]);
        }

        $schoolYear = $establishment->schoolYears()->whereKey($classroom->school_year_id)->firstOrFail();
        $structureNode = array_key_exists('academic_structure_node_id', $validated)
            ? $schoolYear->structureNodes()->whereKey($validated['academic_structure_node_id'])->where('is_active', true)->first()
            : $classroom->academicStructureNode;

        if (! $structureNode instanceof AcademicStructureNode || $structureNode->kind !== 'niveau'
            || $structureNode->children()->where('school_year_id', $schoolYear->id)->where('is_active', true)->exists()
            || ! $this->hasOnlyActiveAncestors($schoolYear, $structureNode)) {
            throw ValidationException::withMessages([
                'academic_structure_node_id' => ['Choisissez un niveau actif de la même année scolaire, sans sous-élément et rattaché à des parents actifs.'],
            ]);
        }

        $division = array_key_exists('division', $validated)
            ? $this->normalizeDivision($validated['division'])
            : $this->normalizeDivision($classroom->division);
        if ($division === null && ! array_key_exists('division', $validated)) {
            $division = $this->divisionFromLegacyName($classroom->name);
        }

        if ($this->hasDuplicate($schoolYear, $structureNode->id, $division, (int) $classroom->id)) {
            throw ValidationException::withMessages([
                'division' => ['Une classe existe déjà pour ce niveau et cette division.'],
            ]);
        }

        if (array_key_exists('class_teacher_id', $validated) && $validated['class_teacher_id'] !== null) {
            $this->assertClassTeacherBelongsToEstablishment($establishment, (int) $validated['class_teacher_id']);
        }

        $updated = DB::transaction(function () use ($classroom, $schoolYear, $structureNode, $division, $validated): Classroom {
            $lockedYear = SchoolYear::query()->whereKey($schoolYear->id)->lockForUpdate()->firstOrFail();
            $locked = Classroom::query()->whereKey($classroom->id)->lockForUpdate()->firstOrFail();
            if ($this->hasDuplicate($lockedYear, $structureNode->id, $division, (int) $locked->id)) {
                throw ValidationException::withMessages([
                    'division' => ['Une classe existe déjà pour ce niveau et cette division.'],
                ]);
            }

            if (
                array_key_exists('academic_structure_node_id', $validated)
                && (int) $structureNode->id !== (int) $locked->academic_structure_node_id
                && $locked->studentEnrollments()
                    ->where('is_current', true)
                    ->whereHas('student', fn (Builder $query) => $query->where('status', 'actif'))
                    ->exists()
            ) {
                throw ValidationException::withMessages([
                    'academic_structure_node_id' => ['Le rattachement ne peut pas changer tant que des élèves actifs sont inscrits dans cette classe. Réaffectez-les d’abord.'],
                ]);
            }

            $attributes = [];
            if (array_key_exists('capacity', $validated)) {
                $attributes['capacity'] = $validated['capacity'];
            }
            if (array_key_exists('academic_structure_node_id', $validated)) {
                $attributes['academic_structure_node_id'] = $structureNode->id;
            }
            if (array_key_exists('division', $validated)) {
                $attributes['division'] = $division;
            }
            if (array_key_exists('class_teacher_id', $validated)) {
                $attributes['class_teacher_id'] = $validated['class_teacher_id'];
            }
            if (array_key_exists('academic_structure_node_id', $validated) || array_key_exists('division', $validated)) {
                $attributes['name'] = trim($structureNode->label.($division === null ? '' : ' '.$division));
            }

            $locked->update($attributes);

            return $locked->refresh();
        });

        $updated->load(['academicStructureNode.parent.parent.parent.parent', 'classTeacher'])
            ->loadCount(['studentEnrollments as student_count' => fn (Builder $query) => $query->where('is_current', true)->whereHas('student', fn (Builder $studentQuery) => $studentQuery->where('status', 'actif'))]);

        return (new ClassroomResource($updated))->response();
    }

    public function generate(Request $request, Establishment $establishment, ClassroomGenerator $generator): JsonResponse
    {
        $validated = $request->validate([
            'school_year_id' => ['sometimes', 'integer', 'exists:school_years,id'],
        ]);
        $schoolYear = isset($validated['school_year_id'])
            ? $establishment->schoolYears()->whereKey($validated['school_year_id'])->firstOrFail()
            : $establishment->schoolYears()->where('is_current', true)->first();

        if (! $schoolYear instanceof SchoolYear) {
            throw ValidationException::withMessages([
                'school_year_id' => ['Aucune année scolaire active n’est configurée pour cet établissement.'],
            ]);
        }

        return response()->json(['data' => ['created_count' => $generator->generate($schoolYear)]]);
    }

    private function hasDuplicate(SchoolYear $schoolYear, int $nodeId, ?string $division, ?int $exceptId = null): bool
    {
        return $schoolYear->classrooms()
            ->where('academic_structure_node_id', $nodeId)
            ->when($exceptId !== null, fn ($query) => $query->where('id', '!=', $exceptId))
            ->get(['id', 'name', 'division'])
            ->contains(function (Classroom $existing) use ($division): bool {
                $existingDivision = $this->normalizeDivision($existing->division)
                    ?? $this->divisionFromLegacyName($existing->name);

                return mb_strtolower((string) $existingDivision) === mb_strtolower((string) $division);
            });
    }

    private function normalizeDivision(?string $division): ?string
    {
        $division = trim((string) $division);

        if ($division === '') {
            return null;
        }

        return mb_strlen($division) === 1 ? mb_strtoupper($division) : $division;
    }

    private function divisionFromLegacyName(?string $name): ?string
    {
        return $name !== null && preg_match('/(?:^|\s)([A-Z])$/iu', trim($name), $matches) === 1
            ? mb_strtoupper($matches[1])
            : null;
    }

    private function assertClassTeacherBelongsToEstablishment(Establishment $establishment, int $staffId): void
    {
        if (! $establishment->staffMembers()->whereKey($staffId)->where('status', 'actif')->exists()) {
            throw ValidationException::withMessages([
                'class_teacher_id' => ['Le titulaire doit être un membre actif du personnel de cet établissement.'],
            ]);
        }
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
}
