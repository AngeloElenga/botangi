<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\ClassroomResource;
use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\Establishment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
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

        return ClassroomResource::collection(
            $schoolYear->classrooms()
                ->with('academicStructureNode')
                ->withCount(['studentEnrollments as student_count' => function (Builder $query): void {
                    $query->where('is_current', true)
                        ->whereHas('student', fn (Builder $studentQuery) => $studentQuery->where('status', 'actif'));
                }])
                ->orderBy('name')
                ->get(),
        );
    }

    public function store(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'school_year_id' => ['required', 'integer', 'exists:school_years,id'],
            'academic_structure_node_id' => ['required', 'integer', 'exists:academic_structure_nodes,id'],
            'name' => ['required', 'string', 'max:120'],
            'capacity' => ['required', 'integer', 'min:1'],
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

        $name = trim($validated['name']);
        $duplicateNameExists = $schoolYear->classrooms()
            ->where('academic_structure_node_id', $structureNode->id)
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])
            ->exists();

        if ($duplicateNameExists) {
            throw ValidationException::withMessages([
                'name' => ['Une classe portant ce nom existe déjà pour cet élément pédagogique.'],
            ]);
        }

        $classroom = Classroom::query()->create([
            'establishment_id' => $establishment->id,
            'school_year_id' => $schoolYear->id,
            'academic_structure_node_id' => $structureNode->id,
            'name' => $name,
            'capacity' => $validated['capacity'],
        ]);

        return (new ClassroomResource($classroom->load('academicStructureNode')))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }
}
