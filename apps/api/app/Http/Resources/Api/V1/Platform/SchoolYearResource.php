<?php

namespace App\Http\Resources\Api\V1\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SchoolYearResource extends JsonResource
{
    /** @return array{id: string, establishment_id: string, label: string, start_date: string|null, end_date: string|null, is_current: bool, academic_regime: string} */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'establishment_id' => (string) $this->establishment_id,
            'label' => $this->label,
            'start_date' => $this->start_date?->toDateString(),
            'end_date' => $this->end_date?->toDateString(),
            'is_current' => (bool) $this->is_current,
            'academic_regime' => $this->academic_regime ?? 'semestriel',
        ];
    }
}
