<?php

namespace App\Http\Resources\Api\V1\Platform;

use App\Models\AcademicStructureNode;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ClassroomResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'establishment_id' => (string) $this->establishment_id,
            'school_year_id' => (string) $this->school_year_id,
            'academic_structure_node_id' => (string) $this->academic_structure_node_id,
            'structure_label' => $this->structurePath(),
            'name' => $this->name,
            'division' => $this->division,
            'full_name' => $this->full_name,
            'group_label' => $this->group_label,
            'class_teacher_id' => $this->class_teacher_id === null ? null : (string) $this->class_teacher_id,
            'class_teacher_name' => $this->classTeacher?->last_name === null
                ? null
                : trim(implode(' ', array_filter([
                    $this->classTeacher->last_name,
                    $this->classTeacher->first_name,
                ]))),
            'capacity' => (int) $this->capacity,
            'student_count' => (int) ($this->student_count ?? 0),
            'capacity_exceeded' => (int) ($this->student_count ?? 0) > (int) $this->capacity,
        ];
    }

    private function structurePath(): string
    {
        $node = $this->academicStructureNode;
        $labels = [];
        $depth = 0;

        while ($node instanceof AcademicStructureNode && $depth < 12) {
            $labels[] = $node->label;
            $node = $node->relationLoaded('parent') ? $node->getRelation('parent') : null;
            $depth++;
        }

        return implode(' > ', array_reverse($labels));
    }
}
