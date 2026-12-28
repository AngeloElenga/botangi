<?php

namespace App\Http\Resources\Api\V1\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EstablishmentProfileResource extends JsonResource
{
    /**
     * @return array{id: string, establishment_id: string, school_type: string, administrative_status: string|null, management_network: string|null, academic_modules: list<string>, academic_options: array<string, list<string>>, custom_academic_options: array<string, list<string>>, valid_from: string|null, valid_until: string|null}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'establishment_id' => (string) $this->establishment_id,
            'school_type' => $this->school_type,
            'administrative_status' => $this->administrative_status,
            'management_network' => $this->management_network,
            'academic_modules' => $this->academic_modules ?? [],
            'academic_options' => $this->academic_options ?? [],
            'custom_academic_options' => $this->custom_academic_options ?? [],
            'valid_from' => $this->valid_from?->toDateString(),
            'valid_until' => $this->valid_until?->toDateString(),
        ];
    }
}
