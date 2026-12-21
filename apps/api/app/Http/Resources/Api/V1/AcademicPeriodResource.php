<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AcademicPeriodResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'school_year_id' => (string) $this->school_year_id,
            'parent_id' => $this->parent_id === null ? null : (string) $this->parent_id,
            'type' => $this->type,
            'is_active' => (bool) $this->is_active,
            'label' => $this->label,
            'position' => $this->position,
            'start_date' => $this->start_date?->format('Y-m-d'),
            'end_date' => $this->end_date?->format('Y-m-d'),
            'is_open' => $this->is_open,
            'closed_at' => $this->closed_at?->toISOString(),
            'closure_type' => $this->closure_type,
        ];
    }
}
