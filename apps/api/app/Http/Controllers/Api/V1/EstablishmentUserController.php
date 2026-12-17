<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\RoleResource;
use App\Models\Establishment;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class EstablishmentUserController extends Controller
{
    public function roles(Establishment $establishment): AnonymousResourceCollection
    {
        return RoleResource::collection(
            Role::query()
                ->with('permissions')
                ->where('scope', Role::SCOPE_ESTABLISHMENT)
                ->orderBy('name')
                ->get(),
        );
    }

    public function index(Establishment $establishment): JsonResponse
    {
        $now = now();
        $users = User::query()
            ->with('establishmentRoles')
            ->whereHas('establishmentRoles', function (Builder $query) use ($establishment, $now): void {
                $query->where('roles.scope', Role::SCOPE_ESTABLISHMENT)
                    ->where('user_establishment_roles.establishment_id', $establishment->getKey())
                    ->whereNull('user_establishment_roles.revoked_at')
                    ->where('user_establishment_roles.valid_from', '<=', $now)
                    ->where(function (Builder $query) use ($now): void {
                        $query->whereNull('user_establishment_roles.valid_until')
                            ->orWhere('user_establishment_roles.valid_until', '>', $now);
                    });
            })
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $users->map(fn (User $user): array => $this->userPayload($user, $establishment))->values(),
        ]);
    }

    public function invite(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email:rfc', 'max:255'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
        ]);
        $role = Role::query()
            ->whereKey($validated['role_id'])
            ->where('scope', Role::SCOPE_ESTABLISHMENT)
            ->first();

        if (! $role instanceof Role) {
            throw ValidationException::withMessages([
                'role_id' => ['Choisissez un rôle d’établissement valide.'],
            ]);
        }

        $email = Str::lower(trim($validated['email']));
        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();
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

        $user = DB::transaction(function () use ($establishment, $request, $role, $user, $validated, $email): User {
            $user ??= User::query()->create([
                'name' => trim($validated['name']),
                'email' => $email,
                'password' => Str::random(64),
            ]);

            if ($this->hasActiveAssignment($user, $role, $establishment)) {
                throw ValidationException::withMessages([
                    'role_id' => ['Cet utilisateur possède déjà ce rôle dans cet établissement.'],
                ]);
            }

            $user->establishmentRoles()->attach($role->getKey(), [
                'establishment_id' => $establishment->getKey(),
                'assigned_by_user_id' => $request->user()?->getAuthIdentifier(),
                'valid_from' => now(),
                'valid_until' => null,
                'revoked_at' => null,
                'revoked_by_user_id' => null,
            ]);

            return $user;
        });

        $invitationSent = $isNewUser
            && Password::sendResetLink(['email' => $email]) === Password::RESET_LINK_SENT;

        return response()->json([
            'data' => $this->userPayload($user->load('establishmentRoles'), $establishment, $role, $isNewUser),
            'invitation_sent' => $invitationSent,
            'message' => $isNewUser
                ? ($invitationSent
                    ? 'Invitation envoyée. La personne pourra définir son mot de passe depuis le lien reçu.'
                    : 'Le compte a été créé, mais l’envoi du lien a échoué.')
                : 'Rôle attribué au compte existant.',
        ], $isNewUser ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    private function hasActiveAssignment(User $user, Role $role, Establishment $establishment): bool
    {
        $now = Carbon::now();

        return $user->establishmentRoles()
            ->where('roles.id', $role->getKey())
            ->wherePivot('establishment_id', $establishment->getKey())
            ->wherePivotNull('revoked_at')
            ->wherePivot('valid_from', '<=', $now)
            ->where(function (Builder $query) use ($now): void {
                $query->whereNull('user_establishment_roles.valid_until')
                    ->orWhere('user_establishment_roles.valid_until', '>', $now);
            })
            ->exists();
    }

    /** @return array<string, mixed> */
    private function userPayload(User $user, Establishment $establishment, ?Role $newRole = null, bool $created = false): array
    {
        $activeRoles = $user->establishmentRoles
            ->filter(fn (Role $role): bool => (string) $role->pivot->establishment_id === (string) $establishment->getKey()
                && $this->assignmentIsActive($role));

        if ($newRole !== null && ! $activeRoles->contains('id', $newRole->getKey())) {
            $activeRoles->push($newRole);
        }

        $memberships = $activeRoles->map(fn (Role $role): array => [
            'scope' => 'school',
            'scope_id' => (string) $establishment->getKey(),
            'role_id' => (string) $role->getKey(),
        ])->values();

        return [
            'id' => (string) $user->getKey(),
            'name' => $user->name,
            'email' => $user->email,
            'status' => $user->is_active ? 'actif' : 'desactive',
            'context_label' => $establishment->name,
            'role_label' => $activeRoles->pluck('name')->unique()->implode(', '),
            'memberships' => $memberships,
            'created' => $created,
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
