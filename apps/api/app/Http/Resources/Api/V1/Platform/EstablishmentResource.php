<?php

namespace App\Http\Resources\Api\V1\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EstablishmentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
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
            'province_id' => $this->province_id === null ? null : (string) $this->province_id,
            'province' => $this->province?->name,
            'city_id' => $this->city_id === null ? null : (string) $this->city_id,
            'city' => $this->city?->name,
            'commune_id' => $this->commune_id === null ? null : (string) $this->commune_id,
            'commune' => $this->commune?->name,
            'quartier_id' => $this->quartier_id === null ? null : (string) $this->quartier_id,
            'quartier' => $this->quartier?->name,
            'locality' => $this->locality,
            'commune_name' => $this->commune_name,
            'quartier_name' => $this->quartier_name,
            'address' => $this->address,
            'profile' => $profile === null
                ? null
                : [
                    'school_type' => $profile->school_type,
                    'administrative_status' => $profile->administrative_status,
                    'management_network' => $profile->management_network,
                    'academic_modules' => $profile->academic_modules ?? [],
                    'academic_options' => $profile->academic_options ?? [],
                    'custom_academic_options' => $profile->custom_academic_options ?? [],
                ],
            'created_at' => $this->created_at->toISOString(),
        ];
    }
}
