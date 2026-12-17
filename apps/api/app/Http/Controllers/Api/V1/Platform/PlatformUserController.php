<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\RoleResource;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;

class PlatformUserController extends Controller
{
    public function roles(): AnonymousResourceCollection
    {
        return RoleResource::collection(
            Role::query()
                ->with('permissions')
                ->where('scope', Role::SCOPE_PLATFORM)
                ->orderBy('scope')
                ->orderBy('name')
                ->get(),
        );
    }

    public function index(): JsonResponse
    {
        $now = now();
        $users = User::query()
            ->with('platformRoles')
            ->whereHas('platformRoles', function (Builder $query) use ($now): void {
                $query->where('roles.scope', Role::SCOPE_PLATFORM)
                    ->whereNull('user_platform_roles.revoked_at')
                    ->where('user_platform_roles.valid_from', '<=', $now)
                    ->where(function (Builder $query) use ($now): void {
                        $query->whereNull('user_platform_roles.valid_until')
                            ->orWhere('user_platform_roles.valid_until', '>', $now);
                    });
            })
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $users->map(fn (User $user): array => $this->userPayload($user))
                ->values(),
        ]);
    }

    public function store(): JsonResponse
    {
        return response()->json([
            'message' => 'Les rôles des agents doivent être gérés par le responsable de leur organisation.',
        ], Response::HTTP_FORBIDDEN);
    }

    /**
     * @return array{id: string, name: string, email: string, status: string, context_label: string, role_label: string, memberships: list<array{scope: string, scope_id: string|null, role_id: string}>}
     */
    private function userPayload(User $user): array
    {
        $memberships = [];

        foreach ($user->platformRoles as $role) {
            if ($this->assignmentIsActive($role)) {
                $memberships[] = [
                    'scope' => 'platform',
                    'scope_id' => null,
                    'role_id' => (string) $role->getKey(),
                    'role_label' => $role->name,
                    'context_label' => 'Plateforme BOTANGI',
                ];
            }
        }

        return [
            'id' => (string) $user->getKey(),
            'name' => $user->name,
            'email' => $user->email,
            'status' => $user->is_active ? 'actif' : 'desactive',
            'memberships' => $memberships,
            'context_label' => collect($memberships)->pluck('context_label')->unique()->implode(', '),
            'role_label' => collect($memberships)->pluck('role_label')->implode(', '),
        ];
    }

    private function assignmentIsActive(Role $role): bool
    {
        $now = Carbon::now();
        $validFrom = Carbon::parse($role->pivot->valid_from);
        $validUntil = $role->pivot->valid_until === null ? null : Carbon::parse($role->pivot->valid_until);

        return $role->pivot->revoked_at === null
            && $validFrom->lessThanOrEqualTo($now)
            && ($validUntil === null || $validUntil->greaterThan($now));
    }
}
