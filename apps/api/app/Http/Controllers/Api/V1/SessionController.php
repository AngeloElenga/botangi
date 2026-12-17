<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AuthSessionResource;
use App\Models\Establishment;
use App\Models\Organization;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

class SessionController extends Controller
{
    public function store(Request $request): Response
    {
        $credentials = $request->validate([
            'email' => ['required', 'email:rfc', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        if (! Auth::guard('web')->attempt([
            'email' => $credentials['email'],
            'password' => $credentials['password'],
            'is_active' => true,
        ])) {
            throw ValidationException::withMessages([
                'email' => ['Adresse e-mail ou mot de passe incorrect.'],
            ]);
        }

        $user = Auth::guard('web')->user();

        if ($user instanceof User && $user->requires_email_verification && ! $user->hasVerifiedEmail()) {
            Auth::guard('web')->logout();

            throw ValidationException::withMessages([
                'email' => ['Confirmez votre adresse e-mail avant de vous connecter.'],
            ]);
        }

        $request->session()->regenerate();

        return response()->noContent();
    }

    public function show(Request $request): AuthSessionResource
    {
        /** @var User $user */
        $user = $request->user();
        $now = now();
        $roleGroups = [
            Role::SCOPE_PLATFORM => [
                $user->platformRoles(),
                'user_platform_roles',
                null,
            ],
            Role::SCOPE_ORGANIZATION => [
                $user->organizationRoles(),
                'user_organization_roles',
                'organization_id',
            ],
            Role::SCOPE_ESTABLISHMENT => [
                $user->establishmentRoles(),
                'user_establishment_roles',
                'establishment_id',
            ],
        ];

        $memberships = [];
        $rolePayloads = [];

        foreach ($roleGroups as $scope => [$relation, $pivotTable, $scopeColumn]) {
            $roles = $this->activeRoles($relation, $pivotTable, $now);

            foreach ($roles as $role) {
                if ($role->scope !== $scope) {
                    continue;
                }

                $roleId = (string) $role->getKey();
                $permissions = $role->permissions->pluck('code');

                if ($scope === Role::SCOPE_PLATFORM) {
                    $permissions = $permissions->filter(
                        fn (string $code): bool => str_starts_with($code, 'platform.'),
                    );
                }

                $rolePayloads[$roleId] ??= [
                    'id' => $roleId,
                    'code' => $role->code,
                    'name' => $role->name,
                    'scope' => $role->scope,
                    'description' => $role->description,
                    'permissions' => $permissions->values()->all(),
                ];

                $memberships[] = [
                    'scope' => $scope,
                    'scope_id' => $scopeColumn === null
                        ? null
                        : (string) $role->pivot->{$scopeColumn},
                    'role_id' => $roleId,
                ];
            }
        }

        $memberships = collect($memberships)
            ->unique(fn (array $membership): string => implode('|', [
                $membership['scope'],
                $membership['scope_id'] ?? '',
                $membership['role_id'],
            ]))
            ->values()
            ->all();

        $membershipCollection = collect($memberships);
        $organizationIds = $membershipCollection
            ->where('scope', Role::SCOPE_ORGANIZATION)
            ->pluck('scope_id')
            ->filter()
            ->map(fn (string $id): int => (int) $id);
        $establishmentIds = $membershipCollection
            ->where('scope', Role::SCOPE_ESTABLISHMENT)
            ->pluck('scope_id')
            ->filter()
            ->map(fn (string $id): int => (int) $id);
        $hasPlatformAccess = $membershipCollection->contains('scope', Role::SCOPE_PLATFORM);

        if ($hasPlatformAccess) {
            $memberships = $membershipCollection
                ->where('scope', Role::SCOPE_PLATFORM)
                ->values()
                ->all();
            $platformRoleIds = collect($memberships)->pluck('role_id')->all();
            $rolePayloads = array_intersect_key($rolePayloads, array_fill_keys($platformRoleIds, true));
            $establishments = new Collection;
            $organizations = new Collection;
        } else {
            $establishmentsQuery = Establishment::query()
                ->with('schoolProfiles')
                ->orderBy('name');
            $establishmentsQuery->where(function (Builder $query) use ($establishmentIds, $organizationIds): void {
                $query->whereIn('id', $establishmentIds)
                    ->orWhereIn('organization_id', $organizationIds);
            });
            $establishments = $establishmentsQuery->get();
            $organizationIds = $organizationIds
                ->merge($establishments->pluck('organization_id'))
                ->unique()
                ->values();
            $organizations = Organization::query()
                ->whereIn('id', $organizationIds)
                ->orderBy('name')
                ->get();
        }

        return new AuthSessionResource([
            'user' => [
                'id' => (string) $user->getKey(),
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->is_active ? 'active' : 'disabled',
                'memberships' => $memberships,
            ],
            'roles' => array_values($rolePayloads),
            'organizations' => $organizations->map(fn (Organization $organization): array => [
                'id' => (string) $organization->getKey(),
                'name' => $organization->name,
                'created_at' => $organization->created_at->toISOString(),
            ])->values()->all(),
            'schools' => $establishments->map(function (Establishment $establishment): array {
                $profile = $establishment->schoolProfiles->first();

                return [
                    'id' => (string) $establishment->getKey(),
                    'code' => $establishment->code,
                    'organization_id' => (string) $establishment->organization_id,
                    'name' => $establishment->name,
                    'matricule_prefix' => $establishment->matricule_prefix,
                    'created_at' => $establishment->created_at->toISOString(),
                    'profile' => $profile === null ? null : [
                        'school_type' => $profile->school_type,
                        'administrative_status' => $profile->administrative_status,
                        'management_network' => $profile->management_network,
                    ],
                ];
            })->values()->all(),
        ]);
    }

    public function sendPasswordResetLink(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email:rfc', 'max:255'],
        ]);
        $email = Str::lower(trim($validated['email']));

        if (User::query()->where('email', $email)->where('is_active', true)->exists()) {
            Password::sendResetLink(['email' => $email]);
        }

        return response()->json([
            'message' => 'Si un compte actif correspond à cette adresse, un lien de réinitialisation sera envoyé.',
        ], 202);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email:rfc', 'max:255'],
            'password' => ['required', 'string', PasswordRule::min(12), 'confirmed'],
        ]);
        $email = Str::lower(trim($validated['email']));

        $status = Password::reset([
            'email' => $email,
            'password' => $validated['password'],
            'password_confirmation' => $validated['password'],
            'token' => $validated['token'],
            'is_active' => true,
        ], function (User $user) use ($validated): void {
            $user->forceFill([
                'password' => $validated['password'],
                'remember_token' => Str::random(60),
            ])->save();
        });

        if ($status !== 'passwords.reset') {
            throw ValidationException::withMessages([
                'email' => ['Ce lien est invalide ou a expiré. Demandez un nouveau lien.'],
            ]);
        }

        return response()->json([
            'message' => 'Le mot de passe a été mis à jour.',
        ]);
    }

    public function destroy(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    /**
     * @return Collection<int, Role>
     */
    private function activeRoles(
        BelongsToMany $relation,
        string $pivotTable,
        Carbon $now,
    ): Collection {
        return $relation
            ->with('permissions')
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(function (Builder $query) use ($pivotTable, $now): void {
                $query->whereNull($pivotTable.'.valid_until')
                    ->orWhere($pivotTable.'.valid_until', '>', $now);
            })
            ->get();
    }
}
