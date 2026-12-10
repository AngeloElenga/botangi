<?php

namespace App\Http\Resources\Api\V1\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OrganizationResource extends JsonResource
{
    /**
     * @return array{id: string, name: string, establishments_count: int, created_at: string}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'name' => $this->name,
            'establishments_count' => (int) $this->establishments_count,
            'created_at' => $this->created_at->toISOString(),
        ];
    }
}
