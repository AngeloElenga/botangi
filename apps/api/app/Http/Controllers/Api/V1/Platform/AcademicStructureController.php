<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\AcademicStructureNodeResource;
use App\Models\AcademicStructureNode;
use App\Models\Establishment;
use App\Models\SchoolYear;
use App\Services\AcademicStructureTemplateGenerator;
use App\Services\ClassroomGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class AcademicStructureController extends Controller
{
    public function index(Establishment $establishment, SchoolYear $schoolYear): AnonymousResourceCollection
    {
        abort_unless((string) $schoolYear->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $nodes = $schoolYear->structureNodes()
            ->orderBy('position')
            ->orderBy('id')
            ->get();

        return AcademicStructureNodeResource::collection($nodes);
    }

    public function completeTemplate(
        Establishment $establishment,
        SchoolYear $schoolYear,
        AcademicStructureTemplateGenerator $templateGenerator,
        ClassroomGenerator $classroomGenerator,
    ): JsonResponse {
        abort_unless((string) $schoolYear->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        [$createdCount, $templateAvailable, $classCount] = DB::transaction(function () use ($establishment, $schoolYear, $templateGenerator, $classroomGenerator): array {
            $lockedSchoolYear = $establishment->schoolYears()
                ->whereKey($schoolYear->id)
                ->lockForUpdate()
                ->firstOrFail();
            $profile = $establishment->schoolProfiles()->latest('id')->first();

            $structureCount = $templateGenerator->completeFor($lockedSchoolYear, $profile);
            $classCount = $classroomGenerator->generate($lockedSchoolYear);

            return [$structureCount, $templateGenerator->hasTemplateFor($profile), $classCount];
        });

        return response()->json([
            'data' => [
                'created_count' => $createdCount,
                'generated_class_count' => $classCount,
                'template_available' => $templateAvailable,
            ],
        ]);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(
        Request $request,
        Establishment $establishment,
        SchoolYear $schoolYear,
        ClassroomGenerator $classroomGenerator,
    ): JsonResponse {
        abort_unless((string) $schoolYear->establishment_id === (string) $establishment->id, Response::HTTP_NOT_FOUND);

        $validated = $request->validate([
            'parent_id' => ['nullable', 'integer', 'exists:academic_structure_nodes,id'],
            'kind' => ['required', 'string', Rule::in(AcademicStructureNode::KINDS)],
            'label' => ['required', 'string', 'max:255'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:65535'],
        ]);

        $parentId = $validated['parent_id'] ?? null;

        if ($parentId !== null && ! $schoolYear->structureNodes()->whereKey($parentId)->where('is_active', true)->exists()) {
            throw ValidationException::withMessages([
                'parent_id' => ['Le parent choisi doit appartenir à la même année scolaire.'],
            ]);
        }

        $node = $schoolYear->structureNodes()->create([
            'parent_id' => $parentId,
            'kind' => $validated['kind'],
            'label' => trim($validated['label']),
            'position' => $validated['position'] ?? 0,
            'is_active' => true,
        ]);

        if ($node->kind === 'niveau') {
            $classroomGenerator->generate($schoolYear);
        }

        return (new AcademicStructureNodeResource($node))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, Establishment $establishment, AcademicStructureNode $node): JsonResponse
    {
        abort_unless(
            $node->schoolYear()->where('establishment_id', $establishment->id)->exists(),
            Response::HTTP_NOT_FOUND,
        );

        $validated = $request->validate([
            'label' => ['sometimes', 'required', 'string', 'max:255'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:65535'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if ($validated === []) {
            throw ValidationException::withMessages([
                'academic_structure_node' => ['Au moins un champ doit être modifié.'],
            ]);
        }

        $node->update($validated);

        return (new AcademicStructureNodeResource($node->refresh()))->response();
    }
}
