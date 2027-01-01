<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AuthSessionResource;
use App\Models\Establishment;
use App\Models\Guardian;
use App\Models\Organization;
use App\Models\Role;
use App\Models\User;
use App\Services\PhoneInvitationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

class SessionController extends Controller
{
    public function store(Request $request): Response
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        $identifier = trim($credentials['email']);
        $isEmail = filter_var($identifier, FILTER_VALIDATE_EMAIL) !== false;
        $user = $isEmail
            ? User::query()->whereRaw('LOWER(email) = ?', [Str::lower($identifier)])->first()
            : User::query()->where('phone', preg_replace('/[^0-9+]/', '', $identifier))->first();

        if (! $user instanceof User || ! $user->is_active || ! Hash::check($credentials['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['E-mail/téléphone ou mot de passe incorrect.'],
            ]);
        }

        if ($user->requires_password_setup) {
            throw ValidationException::withMessages([
                'email' => ['Terminez la première connexion à l’aide du code reçu avant de vous connecter.'],
            ]);
        }

        if ($isEmail && $user->requires_email_verification && ! $user->hasVerifiedEmail()) {
            throw ValidationException::withMessages([
                'email' => ['Confirmez votre adresse e-mail avant de vous connecter.'],
            ]);
        }

        if (! $isEmail && $user->phone_verified_at === null) {
            throw ValidationException::withMessages([
                'email' => ['Confirmez votre numéro de téléphone avant de vous connecter.'],
            ]);
        }

        Auth::guard('web')->login($user);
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

        $guardian = Guardian::query()->where('user_id', $user->getKey())->first();
        if ($guardian !== null) {
            $guardianRoleId = 'guardian.parent';
            $rolePayloads[$guardianRoleId] = [
                'id' => $guardianRoleId,
                'code' => 'guardian.parent',
                'name' => 'Parent / tuteur',
                'scope' => 'guardian',
                'description' => 'Accès aux informations des élèves associés à ce dossier parent.',
                'permissions' => ['parent.portal'],
            ];
            $memberships[] = [
                'scope' => 'guardian',
                'scope_id' => (string) $guardian->getKey(),
                'role_id' => $guardianRoleId,
            ];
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
                ->with(['schoolProfiles', 'province:id,name', 'city:id,name', 'commune:id,name', 'quartier:id,name'])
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
                'phone' => $user->phone,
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
                    'province_id' => $establishment->province_id === null ? null : (string) $establishment->province_id,
                    'province' => $establishment->province?->name,
                    'city_id' => $establishment->city_id === null ? null : (string) $establishment->city_id,
                    'city' => $establishment->city?->name,
                    'commune_id' => $establishment->commune_id === null ? null : (string) $establishment->commune_id,
                    'commune' => $establishment->commune?->name,
                    'quartier_id' => $establishment->quartier_id === null ? null : (string) $establishment->quartier_id,
                    'quartier' => $establishment->quartier?->name,
                    'locality' => $establishment->locality,
                    'commune_name' => $establishment->commune_name,
                    'quartier_name' => $establishment->quartier_name,
                    'address' => $establishment->address,
                    'logo_url' => $establishment->logo_url,
                    'motto' => $establishment->motto,
                    'education_authority' => $establishment->education_authority,
                    'approval_number' => $establishment->approval_number,
                    'secope_number' => $establishment->secope_number,
                    'directeur_nom' => $establishment->directeur_nom ?: $establishment->director?->name,
                    'directeur_user_id' => $establishment->directeur_user_id === null ? null : (string) $establishment->directeur_user_id,
                    'telephone' => $establishment->telephone,
                    'telephone_secondaire' => $establishment->telephone_secondaire,
                    'email' => $establishment->email,
                    'devise_slogan' => $establishment->devise_slogan ?: $establishment->motto,
                    'statut_tutelle' => $establishment->statut_tutelle ?: $profile?->administrative_status,
                    'reseau' => $establishment->reseau ?: $profile?->management_network,
                    'numero_agrement' => $establishment->numero_agrement ?: $establishment->approval_number,
                    'code_secope' => $establishment->code_secope ?: $establishment->secope_number,
                    'proved_sous_division' => $establishment->proved_sous_division,
                    'zone_sante' => $establishment->zone_sante,
                    'cachet_signature_url' => $establishment->cachet_signature_url,
                    'created_at' => $establishment->created_at->toISOString(),
                    'profile' => $profile === null ? null : [
                        'school_type' => $profile->school_type,
                        'administrative_status' => $profile->administrative_status,
                        'management_network' => $profile->management_network,
                        'academic_modules' => $profile->academic_modules ?? [],
                        'academic_options' => $profile->academic_options ?? [],
                        'custom_academic_options' => $profile->custom_academic_options ?? [],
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

    public function acceptInvitation(Request $request, PhoneInvitationService $invitations): JsonResponse
    {
        $validated = $request->validate([
            'phone' => ['required', 'string', 'regex:/^\\+[1-9][0-9\\s().-]{6,20}$/'],
            'code' => ['required', 'digits:6'],
            'password' => ['required', 'string', PasswordRule::min(12), 'confirmed'],
        ]);

        $phone = PhoneInvitationService::normalizePhone($validated['phone']);
        $invitations->accept($phone, $validated['code'], $validated['password']);

        return response()->json([
            'message' => 'Invitation confirmée. Vous pouvez maintenant vous connecter avec votre téléphone.',
        ]);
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
                'requires_password_setup' => false,
                'email_verified_at' => $user->email_verified_at ?? now(),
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
