<?php

namespace App\Http\Resources\Api\V1\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EstablishmentProfileResource extends JsonResource
{
    /**
     * @return array{id: string, establishment_id: string, school_type: string, administrative_status: string|null, management_network: string|null, valid_from: string|null, valid_until: string|null}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'establishment_id' => (string) $this->establishment_id,
            'school_type' => $this->school_type,
            'administrative_status' => $this->administrative_status,
            'management_network' => $this->management_network,
            'valid_from' => $this->valid_from?->toDateString(),
            'valid_until' => $this->valid_until?->toDateString(),
        ];
    }
}
