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
            'label' => $this->label,
            'position' => $this->position,
            'is_open' => $this->is_open,
        ];
    }
}
