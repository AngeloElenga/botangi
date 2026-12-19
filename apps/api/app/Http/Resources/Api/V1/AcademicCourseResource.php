<?php

namespace App\Http\Resources\Api\V1;

use App\Models\AcademicStructureNode;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AcademicCourseResource extends JsonResource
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
            'school_year_id' => (string) $this->academicStructureNode->school_year_id,
            'academic_structure_node_id' => (string) $this->academic_structure_node_id,
            'structure_label' => $this->structurePath(),
            'code' => $this->code,
            'label' => $this->label,
            'activity_type' => $this->activity_type,
            'is_active' => (bool) $this->is_active,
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
