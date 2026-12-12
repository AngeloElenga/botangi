<?php

namespace App\Http\Resources\Api\V1\Platform;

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
            'structure_label' => $this->academicStructureNode->label,
            'name' => $this->name,
            'capacity' => (int) $this->capacity,
            'student_count' => (int) ($this->student_count ?? 0),
        ];
    }
}
