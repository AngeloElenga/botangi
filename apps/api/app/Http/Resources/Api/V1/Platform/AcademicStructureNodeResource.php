<?php

namespace App\Http\Resources\Api\V1\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AcademicStructureNodeResource extends JsonResource
{
    /** @return array{id: string, school_year_id: string, parent_id: string|null, kind: string, label: string, position: int, is_active: bool} */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'school_year_id' => (string) $this->school_year_id,
            'parent_id' => $this->parent_id === null ? null : (string) $this->parent_id,
            'kind' => $this->kind,
            'label' => $this->label,
            'position' => (int) $this->position,
            'is_active' => (bool) $this->is_active,
        ];
    }
}
