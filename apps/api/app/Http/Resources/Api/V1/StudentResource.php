<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StudentResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $currentEnrollment = $this->resource->relationLoaded('currentEnrollment')
            ? $this->resource->getRelation('currentEnrollment')
            : null;
        $guardians = $this->resource->relationLoaded('guardians')
            ? $this->resource->getRelation('guardians')
            : collect();
        $primaryGuardian = $guardians->first(fn ($guardian): bool => (bool) $guardian->pivot->is_primary)
            ?? $guardians->first();
        $initialEnrollment = $this->resource->relationLoaded('enrollments')
            ? $this->resource->getRelation('enrollments')->sortBy('id')->first()
            : $currentEnrollment;

        return [
            'id' => (string) $this->id,
            'establishment_id' => (string) $this->establishment_id,
            'matricule' => $this->matricule,
            'numero_officiel_etat' => $this->numero_officiel_etat,
            'last_name' => $this->last_name,
            'post_name' => $this->post_name,
            'first_name' => $this->first_name,
            'gender' => $this->gender,
            'birth_date' => $this->birth_date?->toDateString(),
            'birth_place' => $this->birth_place,
            'address' => $this->address,
            'class_id' => $currentEnrollment?->classroom_id === null ? null : (string) $currentEnrollment->classroom_id,
            'class_name' => $currentEnrollment?->classroom?->full_name,
            'class_full_name' => $currentEnrollment?->classroom?->full_name,
            'school_year_id' => $currentEnrollment?->school_year_id === null ? null : (string) $currentEnrollment->school_year_id,
            'parent_est_personnel' => (bool) ($currentEnrollment?->parent_is_staff ?? false),
            'status' => $this->status,
            'guardian_ids' => $guardians->pluck('id')->map(fn ($id): string => (string) $id)->values(),
            'primary_guardian' => $primaryGuardian?->full_name,
            'enrolled_at' => $initialEnrollment?->enrolled_at?->toDateString(),
            'balance' => null,
        ];
    }
}
