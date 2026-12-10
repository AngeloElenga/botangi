<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AuthSessionResource extends JsonResource
{
    /**
     * @return array{
     *     user: array{id: string, name: string, email: string, status: string, memberships: array<int, array{scope: string, scope_id: string|null, role_id: string}>},
     *     roles: array<int, array{id: string, code: string, name: string, scope: string, description: string|null, permissions: array<int, string>}>
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'user' => $this->resource['user'],
            'roles' => $this->resource['roles'],
        ];
    }
}
