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
            'logo_path' => $this->logo_path,
            'logo_url' => $this->logo_url,
            'motto' => $this->motto,
            'education_authority' => $this->education_authority,
            'approval_number' => $this->approval_number,
            'secope_number' => $this->secope_number,
            'directeur_nom' => $this->directeur_nom ?: $this->director?->name,
            'directeur_user_id' => $this->directeur_user_id === null ? null : (string) $this->directeur_user_id,
            'telephone' => $this->telephone,
            'telephone_secondaire' => $this->telephone_secondaire,
            'email' => $this->email,
            'devise_slogan' => $this->devise_slogan ?: $this->motto,
            'statut_tutelle' => $this->statut_tutelle ?: $profile?->administrative_status,
            'reseau' => $this->reseau ?: $profile?->management_network,
            'numero_agrement' => $this->numero_agrement ?: $this->approval_number,
            'code_secope' => $this->code_secope ?: $this->secope_number,
            'proved_sous_division' => $this->proved_sous_division,
            'zone_sante' => $this->zone_sante,
            'cachet_signature_path' => $this->cachet_signature_path,
            'cachet_signature_url' => $this->cachet_signature_url,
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
