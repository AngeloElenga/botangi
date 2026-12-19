<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\RoleResource;
use App\Models\Establishment;
use App\Models\Organization;
use App\Models\Role;
use App\Models\User;
use App\Services\InvitationDeliveryService;
use App\Services\PhoneInvitationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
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

class OrganizationUserController extends Controller
{
    public function roles(Organization $organization): AnonymousResourceCollection
    {
        return RoleResource::collection(
            Role::query()
                ->with('permissions')
                ->whereIn('scope', [Role::SCOPE_ORGANIZATION, Role::SCOPE_ESTABLISHMENT])
                ->orderBy('scope')
                ->orderBy('name')
                ->get(),
        );
    }

    public function index(Organization $organization): JsonResponse
    {
        $now = now();
        $establishments = $organization->establishments()->orderBy('name')->get();
        $establishmentIds = $establishments->modelKeys();
        $organizationUserIds = DB::table('user_organization_roles')
            ->where('organization_id', $organization->getKey())
            ->whereNull('revoked_at')
            ->where('valid_from', '<=', $now)
            ->where(function (QueryBuilder $query) use ($now): void {
                $query->whereNull('valid_until')->orWhere('valid_until', '>', $now);
            })
            ->pluck('user_id');
        $establishmentUserIds = collect();

        if ($establishmentIds !== []) {
            $establishmentUserIds = DB::table('user_establishment_roles')
                ->whereIn('establishment_id', $establishmentIds)
                ->whereNull('revoked_at')
                ->where('valid_from', '<=', $now)
                ->where(function (QueryBuilder $query) use ($now): void {
                    $query->whereNull('valid_until')->orWhere('valid_until', '>', $now);
                })
                ->pluck('user_id');
        }

        $users = User::query()
            ->with(['organizationRoles', 'establishmentRoles'])
            ->whereKey($organizationUserIds->merge($establishmentUserIds)->unique())
            ->orderBy('name')
            ->get();
        $establishmentNames = $establishments->mapWithKeys(
            fn (Establishment $establishment): array => [(string) $establishment->getKey() => $establishment->name],
        );

        return response()->json([
            'data' => $users->map(fn (User $user): array => $this->userPayload(
                $user,
                $organization,
                $establishmentIds,
                $establishmentNames,
            ))->values(),
        ]);
    }

    public function invite(Request $request, Organization $organization, InvitationDeliveryService $invitations): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email:rfc', 'max:255', 'required_without:phone'],
            'phone' => ['nullable', 'string', 'regex:/^\+[1-9][0-9\s().-]{6,20}$/', 'required_without:email'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'scope' => ['required', Rule::in([Role::SCOPE_ORGANIZATION, Role::SCOPE_ESTABLISHMENT])],
            'scope_id' => ['required', 'integer'],
        ]);

        if (filled($validated['email'] ?? null) && filled($validated['phone'] ?? null)) {
            throw ValidationException::withMessages([
                'phone' => ['Choisissez une seule méthode d’invitation : e-mail ou téléphone.'],
            ]);
        }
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

        if ($scope === Role::SCOPE_ORGANIZATION) {
            if ((string) $validated['scope_id'] !== (string) $organization->getKey()) {
                abort(Response::HTTP_NOT_FOUND);
            }

            $contextName = $organization->name;
        } else {
            $establishment = $organization->establishments()
                ->whereKey($validated['scope_id'])
                ->first();

            if (! $establishment instanceof Establishment) {
                abort(Response::HTTP_NOT_FOUND);
            }

            $contextName = $establishment->name;
        }

        $email = filled($validated['email'] ?? null) ? Str::lower(trim($validated['email'])) : null;
        $phone = filled($validated['phone'] ?? null) ? PhoneInvitationService::normalizePhone($validated['phone']) : null;
        $user = $email !== null
            ? User::query()->whereRaw('LOWER(email) = ?', [$email])->first()
            : User::query()->where('phone', $phone)->first();
        $isNewUser = $user === null;

        $now = now();

        if ($user?->platformRoles()
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(function (Builder $query) use ($now): void {
                $query->whereNull('user_platform_roles.valid_until')
                    ->orWhere('user_platform_roles.valid_until', '>', $now);
            })
            ->exists()) {
            throw ValidationException::withMessages([
                'email' => ['Un compte administrateur BOTANGI ne peut pas recevoir un rôle d’établissement.'],
            ]);
        }

        $user = DB::transaction(function () use ($email, $phone, $organization, $request, $role, $scope, $user, $validated): User {
            $user ??= User::query()->create([
                'name' => trim($validated['name']),
                'email' => $email,
                'phone' => $phone,
                'password' => Str::random(64),
                'requires_password_setup' => true,
            ]);

            if ($this->hasActiveAssignment($user, $role, $scope, $validated['scope_id'])) {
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
                    'organization_id' => $organization->getKey(),
                ]);
            } else {
                $user->establishmentRoles()->attach($role->getKey(), [
                    ...$assignment,
                    'establishment_id' => $validated['scope_id'],
                ]);
            }

            return $user;
        });

        $delivery = $user->requires_password_setup
            ? $invitations->send($user)
            : [
                'success' => true,
                'throttled' => false,
                'invitation_sent' => false,
                'invitation_logged' => false,
                'invitation_channel' => 'none',
                'manual_code' => null,
                'message' => 'Rôle attribué au compte existant. La personne peut se connecter avec son compte.',
            ];

        return response()->json([
            'data' => [
                'id' => (string) $user->getKey(),
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'status' => $user->is_active ? 'actif' : 'desactive',
                'context_label' => $contextName,
                'role_label' => $role->name,
                'memberships' => [[
                    'scope' => $scope === Role::SCOPE_ESTABLISHMENT ? 'school' : 'organization',
                    'scope_id' => (string) $validated['scope_id'],
                    'role_id' => (string) $role->getKey(),
                ]],
                'created' => $isNewUser,
                'invitation_pending' => (bool) $user->requires_password_setup,
            ],
            'invitation_sent' => $delivery['invitation_sent'],
            'invitation_logged' => $delivery['invitation_logged'],
            'invitation_channel' => $delivery['invitation_channel'],
            'manual_code' => $delivery['manual_code'] ?? null,
            'message' => $delivery['message'],
        ], $isNewUser ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    public function resendInvitation(Organization $organization, User $user, InvitationDeliveryService $invitations): JsonResponse
    {
        abort_unless($this->userHasActiveOrganizationMembership($user, $organization), Response::HTTP_NOT_FOUND);

        if (! $user->requires_password_setup) {
            throw ValidationException::withMessages([
                'invitation' => ['Ce compte a déjà terminé sa première connexion. Il peut utiliser la procédure « Mot de passe oublié » si nécessaire.'],
            ]);
        }

        $delivery = $invitations->send($user);
        $statusCode = $delivery['success']
            ? Response::HTTP_OK
            : ($delivery['throttled'] ? Response::HTTP_TOO_MANY_REQUESTS : Response::HTTP_UNPROCESSABLE_ENTITY);

        return response()->json([
            'invitation_sent' => $delivery['invitation_sent'],
            'invitation_logged' => $delivery['invitation_logged'],
            'invitation_channel' => $delivery['invitation_channel'],
            'manual_code' => $delivery['manual_code'] ?? null,
            'invitation_pending' => true,
            'message' => $delivery['message'],
        ], $statusCode);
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
            ->where(function (Builder $query) use ($now, $pivotTable): void {
                $query->whereNull($pivotTable.'.valid_until')
                    ->orWhere($pivotTable.'.valid_until', '>', $now);
            })
            ->exists();
    }

    /**
     * @param  list<int>  $establishmentIds
     * @param  Collection<string, string>  $establishmentNames
     * @return array{id: string, name: string, email: string|null, phone: string|null, status: string, context_label: string, role_label: string, memberships: list<array{scope: string, scope_id: string, role_id: string}>}
     */
    private function userPayload(
        User $user,
        Organization $organization,
        array $establishmentIds,
        Collection $establishmentNames,
    ): array {
        $memberships = [];

        foreach ($user->organizationRoles as $role) {
            if ((string) $role->pivot->organization_id === (string) $organization->getKey() && $this->assignmentIsActive($role)) {
                $memberships[] = [
                    'scope' => 'organization',
                    'scope_id' => (string) $organization->getKey(),
                    'role_id' => (string) $role->getKey(),
                    'role_label' => $role->name,
                    'context_label' => $organization->name,
                ];
            }
        }

        foreach ($user->establishmentRoles as $role) {
            $establishmentId = (string) $role->pivot->establishment_id;

            if (in_array((int) $establishmentId, $establishmentIds, true) && $this->assignmentIsActive($role)) {
                $memberships[] = [
                    'scope' => 'school',
                    'scope_id' => $establishmentId,
                    'role_id' => (string) $role->getKey(),
                    'role_label' => $role->name,
                    'context_label' => $establishmentNames->get($establishmentId, 'Établissement'),
                ];
            }
        }

        return [
            'id' => (string) $user->getKey(),
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'status' => $user->is_active ? 'actif' : 'desactive',
            'memberships' => $memberships,
            'context_label' => collect($memberships)->pluck('context_label')->unique()->implode(', '),
            'role_label' => collect($memberships)->pluck('role_label')->implode(', '),
            'invitation_pending' => (bool) $user->requires_password_setup,
        ];
    }

    private function userHasActiveOrganizationMembership(User $user, Organization $organization): bool
    {
        $now = Carbon::now();
        $hasOrganizationRole = $user->organizationRoles()
            ->where('roles.scope', Role::SCOPE_ORGANIZATION)
            ->wherePivot('organization_id', $organization->getKey())
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(function (Builder $query) use ($now): void {
                $query->whereNull('user_organization_roles.valid_until')
                    ->orWhere('user_organization_roles.valid_until', '>', $now);
            })
            ->exists();

        if ($hasOrganizationRole) {
            return true;
        }

        $establishmentIds = $organization->establishments()->pluck('id');

        return $user->establishmentRoles()
            ->where('roles.scope', Role::SCOPE_ESTABLISHMENT)
            ->whereIn('user_establishment_roles.establishment_id', $establishmentIds)
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(function (Builder $query) use ($now): void {
                $query->whereNull('user_establishment_roles.valid_until')
                    ->orWhere('user_establishment_roles.valid_until', '>', $now);
            })
            ->exists();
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
