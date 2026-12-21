<?php

namespace App\Services;

use App\Models\AcademicStructureNode;
use App\Models\Classroom;
use App\Models\SchoolYear;
use Illuminate\Support\Facades\DB;

class ClassroomGenerator
{
    /**
     * Generate one default room for every active terminal level missing a non-divided classroom.
     */
    public function generate(SchoolYear $year): int
    {
        return DB::transaction(function () use ($year): int {
            $lockedYear = SchoolYear::query()->whereKey($year->getKey())->lockForUpdate()->firstOrFail();
            $levels = $lockedYear->structureNodes()
                ->where('kind', 'niveau')
                ->where('is_active', true)
                ->whereDoesntHave('children', fn ($query) => $query->where('school_year_id', $lockedYear->id)->where('is_active', true))
                ->with('parent.parent.parent.parent')
                ->orderBy('position')
                ->orderBy('id')
                ->get();
            $createdCount = 0;

            foreach ($levels as $level) {
                if (! $this->hasOnlyActiveAncestors($lockedYear, $level)) {
                    continue;
                }

                $alreadyHasBaseClass = $lockedYear->classrooms()
                    ->where('academic_structure_node_id', $level->id)
                    ->get(['name', 'division'])
                    ->contains(fn (Classroom $classroom): bool => $classroom->division === null
                        && preg_match('/(?:^|\s)[A-Z]$/iu', trim($classroom->name)) !== 1);

                if ($alreadyHasBaseClass) {
                    continue;
                }

                Classroom::query()->create([
                    'establishment_id' => $lockedYear->establishment_id,
                    'school_year_id' => $lockedYear->id,
                    'academic_structure_node_id' => $level->id,
                    'name' => $level->label,
                    'division' => null,
                    'capacity' => 45,
                ]);
                $createdCount++;
            }

            return $createdCount;
        });
    }

    private function hasOnlyActiveAncestors(SchoolYear $year, AcademicStructureNode $node): bool
    {
        $parentId = $node->parent_id;
        $visited = [];

        while ($parentId !== null) {
            if (isset($visited[$parentId])) {
                return false;
            }

            $visited[$parentId] = true;
            $parent = $year->structureNodes()->whereKey($parentId)->first();
            if (! $parent instanceof AcademicStructureNode || ! $parent->is_active) {
                return false;
            }

            $parentId = $parent->parent_id;
        }

        return true;
    }
}
