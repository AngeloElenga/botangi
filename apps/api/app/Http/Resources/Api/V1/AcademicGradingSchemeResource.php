<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AcademicGradingSchemeResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'school_year_id' => (string) $this->school_year_id,
            'version' => (int) $this->version,
            'scale_maximum' => (float) $this->scale_maximum,
            'pass_mark' => $this->pass_mark === null ? null : (float) $this->pass_mark,
            'source_reference' => $this->source_reference,
            'is_active' => (bool) $this->is_active,
            'created_at' => $this->created_at?->toISOString(),
            'period_coefficients' => $this->periodCoefficients->map(fn ($coefficient): array => [
                'academic_period_id' => (string) $coefficient->academic_period_id,
                'period_label' => $coefficient->academicPeriod?->label ?? '',
                'period_type' => $coefficient->academicPeriod?->type ?? '',
                'coefficient' => (float) $coefficient->coefficient,
            ])->values(),
        ];
    }
}
