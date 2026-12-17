<?php

namespace App\Http\Resources\Api\V1\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EstablishmentResource extends JsonResource
{
    /**
     * @return array{id: string, code: string|null, organization_id: string, organization_name: string, name: string, timezone: string|null, matricule_prefix: string|null, profile: array{school_type: string, administrative_status: string|null, management_network: string|null}|null, created_at: string}
     */
    public function toArray(Request $request): array
    {
        $profile = $this->schoolProfiles->first();

        return [
            'id' => (string) $this->id,
            'code' => $this->code,
            'organization_id' => (string) $this->organization_id,
            'organization_name' => $this->organization->name,
            'name' => $this->name,
            'timezone' => $this->timezone,
            'matricule_prefix' => $this->matricule_prefix,
            'profile' => $profile === null
                ? null
                : [
                    'school_type' => $profile->school_type,
                    'administrative_status' => $profile->administrative_status,
                    'management_network' => $profile->management_network,
                ],
            'created_at' => $this->created_at->toISOString(),
        ];
    }
}
