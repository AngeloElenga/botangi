<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\RoleResource;
use App\Models\Establishment;
use App\Models\Organization;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class PlatformUserController extends Controller
{
    public function roles(): AnonymousResourceCollection
    {
        return RoleResource::collection(
            Role::query()
                ->with('permissions')
                ->orderBy('scope')
                ->orderBy('name')
                ->get(),
        );
    }

    public function index(): JsonResponse
    {
        $users = User::query()
            ->with(['platformRoles', 'organizationRoles', 'establishmentRoles'])
            ->orderBy('name')
            ->get();
        $organizationIds = $users->flatMap(fn (User $user) => $user->organizationRoles->map(
            fn (Role $role): int => (int) $role->pivot->organization_id,
        ))->unique()->values();
        $establishmentIds = $users->flatMap(fn (User $user) => $user->establishmentRoles->map(
            fn (Role $role): int => (int) $role->pivot->establishment_id,
        ))->unique()->values();
        $organizationNames = Organization::query()->whereKey($organizationIds)->pluck('name', 'id');
        $establishmentNames = Establishment::query()->whereKey($establishmentIds)->pluck('name', 'id');

        return response()->json([
            'data' => $users->map(fn (User $user): array => $this->userPayload($user, $organizationNames, $establishmentNames))
                ->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email:rfc', 'max:255'],
            'password' => ['nullable', 'string', 'min:12', 'confirmed'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'scope' => ['required', Rule::in([Role::SCOPE_ORGANIZATION, Role::SCOPE_ESTABLISHMENT])],
            'scope_id' => ['required', 'integer'],
        ]);

        $scope = $validated['scope'];
        $role = Role::query()
            ->whereKey($validated['role_id'])
            ->where('scope', $scope)
            ->first();

        if (! $role instanceof Role) {
            throw ValidationException::withMessages([
                'role_id' => ['Le rôle choisi ne correspond pas au contexte sélectionné.'],
            ]);
        }

        $context = $scope === Role::SCOPE_ORGANIZATION
            ? Organization::query()->find($validated['scope_id'])
            : Establishment::query()->find($validated['scope_id']);

        if ($context === null) {
            throw ValidationException::withMessages([
                'scope_id' => ['Choisissez une organisation ou un établissement existant.'],
            ]);
        }

        $email = Str::lower(trim($validated['email']));
        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();
        $isNewUser = $user === null;

        if ($isNewUser && blank($validated['password'] ?? null)) {
            throw ValidationException::withMessages([
                'password' => ['Définissez un mot de passe initial d’au moins 12 caractères pour ce nouveau compte.'],
            ]);
        }

        if (! $isNewUser && filled($validated['password'] ?? null)) {
            throw ValidationException::withMessages([
                'password' => ['Ce compte existe déjà. Laissez le mot de passe vide pour lui attribuer un rôle sans le modifier.'],
            ]);
        }

        $user = DB::transaction(function () use ($context, $email, $request, $role, $scope, $user, $validated): User {
            $user ??= User::query()->create([
                'name' => trim($validated['name']),
                'email' => $email,
                'password' => $validated['password'],
            ]);

            if ($this->hasActiveAssignment($user, $role, $scope, $context->getKey())) {
                throw ValidationException::withMessages([
                    'role_id' => ['Cet utilisateur possède déjà ce rôle dans ce contexte.'],
                ]);
            }

            $assignment = [
                'assigned_by_user_id' => $request->user()?->getAuthIdentifier(),
                'valid_from' => now(),
                'valid_until' => null,
                'revoked_at' => null,
                'revoked_by_user_id' => null,
            ];

            if ($scope === Role::SCOPE_ORGANIZATION) {
                $user->organizationRoles()->attach($role->getKey(), [
                    ...$assignment,
                    'organization_id' => $context->getKey(),
                ]);
            } else {
                $user->establishmentRoles()->attach($role->getKey(), [
                    ...$assignment,
                    'establishment_id' => $context->getKey(),
                ]);
            }

            return $user;
        });

        return response()->json([
            'data' => [
                'id' => (string) $user->getKey(),
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->is_active ? 'actif' : 'desactive',
                'context_label' => $context->name,
                'role_label' => $role->name,
                'memberships' => [[
                    'scope' => $scope === Role::SCOPE_ESTABLISHMENT ? 'school' : 'organization',
                    'scope_id' => (string) $context->getKey(),
                    'role_id' => (string) $role->getKey(),
                ]],
                'created' => $isNewUser,
            ],
            'message' => $isNewUser
                ? 'Compte créé et rôle attribué.'
                : 'Rôle attribué au compte existant.',
        ], $isNewUser ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    private function hasActiveAssignment(User $user, Role $role, string $scope, int|string $scopeId): bool
    {
        $relation = $scope === Role::SCOPE_ORGANIZATION
            ? $user->organizationRoles()
            : $user->establishmentRoles();
        $scopeColumn = $scope === Role::SCOPE_ORGANIZATION ? 'organization_id' : 'establishment_id';
        $pivotTable = $scope === Role::SCOPE_ORGANIZATION ? 'user_organization_roles' : 'user_establishment_roles';
        $now = Carbon::now();

        return $relation
            ->where('roles.id', $role->getKey())
            ->wherePivot($scopeColumn, $scopeId)
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(function ($query) use ($now, $pivotTable): void {
                $query->whereNull($pivotTable.'.valid_until')
                    ->orWhere($pivotTable.'.valid_until', '>', $now);
            })
            ->exists();
    }

    /**
     * @param  Collection<int, string>  $organizationNames
     * @param  Collection<int, string>  $establishmentNames
     * @return array{id: string, name: string, email: string, status: string, context_label: string, role_label: string, memberships: list<array{scope: string, scope_id: string|null, role_id: string}>}
     */
    private function userPayload(User $user, Collection $organizationNames, Collection $establishmentNames): array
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

        foreach ($user->organizationRoles as $role) {
            if ($this->assignmentIsActive($role)) {
                $scopeId = (string) $role->pivot->organization_id;
                $memberships[] = [
                    'scope' => 'organization',
                    'scope_id' => $scopeId,
                    'role_id' => (string) $role->getKey(),
                    'role_label' => $role->name,
                    'context_label' => $organizationNames[$scopeId] ?? 'Organisation',
                ];
            }
        }

        foreach ($user->establishmentRoles as $role) {
            if ($this->assignmentIsActive($role)) {
                $scopeId = (string) $role->pivot->establishment_id;
                $memberships[] = [
                    'scope' => 'school',
                    'scope_id' => $scopeId,
                    'role_id' => (string) $role->getKey(),
                    'role_label' => $role->name,
                    'context_label' => $establishmentNames[$scopeId] ?? 'Établissement',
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
