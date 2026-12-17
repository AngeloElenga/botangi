<?php

namespace App\Http\Middleware;

use App\Models\Establishment;
use App\Models\Organization;
use App\Models\Role;
use App\Models\User;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserHasPermission
{
    /**
     * Check the requested permission against the user's role assignments and route scope.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->user();

        if (! $user instanceof User || ! $user->is_active) {
            return response()->json([
                'message' => 'Authentification requise.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $organization = $this->resolveOrganization($request);
        $establishment = $this->resolveEstablishment($request);

        if ($organization !== null
            && $establishment !== null
            && (string) $organization->getKey() !== (string) $establishment->organization_id) {
            return response()->json([
                'message' => 'Ressource introuvable.',
            ], Response::HTTP_NOT_FOUND);
        }

        $now = now();

        if (str_starts_with($permission, 'platform.')) {
            if ($this->roleHasPermission(
                $user->platformRoles(),
                'user_platform_roles',
                Role::SCOPE_PLATFORM,
                $permission,
                $now,
            )) {
                return $next($request);
            }

            return response()->json([
                'message' => 'Vous n’avez pas la permission requise.',
            ], Response::HTTP_FORBIDDEN);
        }

        if ($this->hasActivePlatformRole($user, $now)) {
            return response()->json([
                'message' => 'Un administrateur BOTANGI ne peut pas accéder à l’espace d’un établissement.',
            ], Response::HTTP_FORBIDDEN);
        }

        if ($establishment !== null) {
            if ($this->roleHasPermission(
                $user->establishmentRoles(),
                'user_establishment_roles',
                Role::SCOPE_ESTABLISHMENT,
                $permission,
                $now,
                'establishment_id',
                $establishment->getKey(),
            )) {
                return $next($request);
            }

            if ($this->organizationRoleHasPermission(
                $user,
                $permission,
                $now,
                $establishment->organization_id,
            )) {
                return $next($request);
            }
        } elseif ($organization !== null && $this->organizationRoleHasPermission(
            $user,
            $permission,
            $now,
            $organization->getKey(),
        )) {
            return $next($request);
        }

        return response()->json([
            'message' => 'Vous n’avez pas la permission requise.',
        ], Response::HTTP_FORBIDDEN);
    }

    private function hasActivePlatformRole(User $user, Carbon $now): bool
    {
        return $user->platformRoles()
            ->where('roles.scope', Role::SCOPE_PLATFORM)
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(function (Builder $query) use ($now): void {
                $query->whereNull('user_platform_roles.valid_until')
                    ->orWhere('user_platform_roles.valid_until', '>', $now);
            })
            ->exists();
    }

    private function organizationRoleHasPermission(
        User $user,
        string $permission,
        Carbon $now,
        int|string $organizationId,
    ): bool {
        return $this->roleHasPermission(
            $user->organizationRoles(),
            'user_organization_roles',
            Role::SCOPE_ORGANIZATION,
            $permission,
            $now,
            'organization_id',
            $organizationId,
        );
    }

    private function roleHasPermission(
        BelongsToMany $roles,
        string $pivotTable,
        string $roleScope,
        string $permission,
        Carbon $now,
        ?string $scopeColumn = null,
        int|string|null $scopeId = null,
    ): bool {
        $query = $roles
            ->where('roles.scope', $roleScope)
            ->whereHas('permissions', function (Builder $query) use ($permission): void {
                $query->where('permissions.code', $permission);
            })
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(function (Builder $query) use ($now, $pivotTable): void {
                $query->whereNull($pivotTable.'.valid_until')
                    ->orWhere($pivotTable.'.valid_until', '>', $now);
            });

        if ($scopeColumn !== null) {
            $query->wherePivot($scopeColumn, $scopeId);
        }

        return $query->exists();
    }

    private function resolveOrganization(Request $request): ?Organization
    {
        $routeValue = $request->route('organization');

        if ($routeValue === null) {
            return null;
        }

        if ($routeValue instanceof Organization) {
            return $routeValue;
        }

        if (! is_int($routeValue) && (! is_string($routeValue) || ! ctype_digit($routeValue))) {
            abort(Response::HTTP_NOT_FOUND);
        }

        return Organization::query()->findOrFail($routeValue);
    }

    private function resolveEstablishment(Request $request): ?Establishment
    {
        $routeValue = $request->route('establishment') ?? $request->route('school');

        if ($routeValue === null) {
            return null;
        }

        if ($routeValue instanceof Establishment) {
            return $routeValue;
        }

        if (! is_int($routeValue) && (! is_string($routeValue) || ! ctype_digit($routeValue))) {
            abort(Response::HTTP_NOT_FOUND);
        }

        return Establishment::query()->findOrFail($routeValue);
    }
}
