<?php

namespace App\Http\Resources\Api\V1\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EstablishmentProfileOptionResource extends JsonResource
{
    /**
     * @return array{id: string, organization_id: string|null, organization_name: string|null, field: string, label: string, is_active: bool}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'organization_id' => $this->organization_id === null ? null : (string) $this->organization_id,
            'organization_name' => $this->organization?->name,
            'field' => $this->field,
            'label' => $this->label,
            'is_active' => (bool) $this->is_active,
        ];
    }
}
