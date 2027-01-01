<?php

namespace App\Http\Resources\Api\V1\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RoleResource extends JsonResource
{
    /**
     * @return array{id: string, code: string, label: string, scope: string, description: string|null, permissions: list<string>}
     */
    public function toArray(Request $request): array
    {
        $permissions = $this->permissions->pluck('code');

        if ($this->scope === 'platform') {
            $permissions = $permissions->filter(fn (string $code): bool => str_starts_with($code, 'platform.'));
        }

        return [
            'id' => (string) $this->id,
            'code' => $this->code,
            'label' => $this->name,
            'scope' => $this->scope === 'establishment' ? 'school' : $this->scope,
            'description' => $this->description,
            'permissions' => $permissions->values()->all(),
            'permission_details' => $this->permissions
                ->filter(fn ($permission): bool => $permissions->contains($permission->code))
                ->map(fn ($permission): array => [
                    'code' => $permission->code,
                    'label' => $permission->name,
                    'description' => $permission->description,
                ])
                ->values()
                ->all(),
        ];
    }
}
