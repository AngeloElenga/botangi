<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StaffMemberResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'establishment_id' => (string) $this->establishment_id,
            'staff_function_id' => (string) $this->staff_function_id,
            'function_label' => $this->staffFunction?->label,
            'category' => $this->staffFunction?->category,
            'matricule' => $this->matricule,
            'last_name' => $this->last_name,
            'first_name' => $this->first_name,
            'gender' => $this->gender,
            'phone' => $this->phone,
            'email' => $this->email,
            'status' => $this->status,
            'scheduled_start' => substr((string) $this->scheduled_start, 0, 5),
            'scheduled_end' => substr((string) $this->scheduled_end, 0, 5),
            'hired_at' => $this->hired_at?->toDateString(),
        ];
    }
}
