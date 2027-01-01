<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Platform\EstablishmentResource;
use App\Models\Establishment;
use App\Models\EstablishmentProfile;
use App\Models\User;
use App\Services\EstablishmentLocation;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EstablishmentDetailsController extends Controller
{
    public function update(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate(array_merge([
            'name' => ['required', 'string', 'max:255'],
            'motto' => ['nullable', 'string', 'max:255'],
            'education_authority' => ['nullable', 'string', 'max:255'],
            'approval_number' => ['nullable', 'string', 'max:100'],
            'secope_number' => ['nullable', 'string', 'max:100'],
            'numero_agrement' => ['nullable', 'string', 'max:100'],
            'code_secope' => ['nullable', 'string', 'max:100'],
            'directeur_nom' => ['nullable', 'string', 'max:255'],
            'directeur_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'telephone' => ['nullable', 'string', 'max:32'],
            'telephone_secondaire' => ['nullable', 'string', 'max:32'],
            'email' => ['nullable', 'email:rfc', 'max:255'],
            'devise_slogan' => ['nullable', 'string', 'max:255'],
            'statut_tutelle' => ['nullable', 'string', 'max:255'],
            'reseau' => [
                'nullable',
                'string',
                'max:32',
                Rule::requiredIf($request->input('statut_tutelle') === EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE),
                Rule::prohibitedIf($request->input('statut_tutelle') !== EstablishmentProfile::STATUS_PUBLIC_CONVENTIONNE),
                Rule::in(array_keys(EstablishmentProfile::MANAGEMENT_NETWORKS)),
            ],
            'proved_sous_division' => ['nullable', 'string', 'max:255'],
            'zone_sante' => ['nullable', 'string', 'max:255'],
        ], EstablishmentLocation::rules($request)));

        $director = null;
        if (! empty($validated['directeur_user_id'])) {
            $director = $this->directorCandidatesQuery($establishment)
                ->whereKey($validated['directeur_user_id'])
                ->first();

            if (! $director instanceof User) {
                throw ValidationException::withMessages([
                    'directeur_user_id' => ['Le directeur choisi doit être un compte actif de cette organisation ou de cet établissement.'],
                ]);
            }
        }

        $slogan = $validated['devise_slogan'] ?? $validated['motto'] ?? null;
        $approvalNumber = $validated['numero_agrement'] ?? $validated['approval_number'] ?? null;
        $secopeNumber = $validated['code_secope'] ?? $validated['secope_number'] ?? null;

        $establishment->update([
            'name' => trim($validated['name']),
            'directeur_user_id' => $director?->getKey(),
            'directeur_nom' => trim($validated['directeur_nom'] ?? $director?->name ?? '') ?: null,
            'telephone' => trim($validated['telephone'] ?? '') ?: null,
            'telephone_secondaire' => trim($validated['telephone_secondaire'] ?? '') ?: null,
            'email' => isset($validated['email']) ? trim($validated['email']) : null,
            'devise_slogan' => $slogan,
            'motto' => $slogan,
            'statut_tutelle' => $validated['statut_tutelle'] ?? null,
            'reseau' => $validated['reseau'] ?? null,
            'proved_sous_division' => $validated['proved_sous_division'] ?? null,
            'zone_sante' => $validated['zone_sante'] ?? null,
            'education_authority' => $validated['education_authority'] ?? null,
            'approval_number' => $approvalNumber,
            'secope_number' => $secopeNumber,
            'numero_agrement' => $approvalNumber,
            'code_secope' => $secopeNumber,
        ] + EstablishmentLocation::values($validated));

        $establishment->load([
            'organization:id,name',
            'schoolProfiles' => function (HasMany $query): void {
                $query->latest('id');
            },
            'province:id,name',
            'city:id,name',
            'commune:id,name',
            'quartier:id,name',
        ]);

        return (new EstablishmentResource($establishment))->response();
    }

    public function directorCandidates(Establishment $establishment): JsonResponse
    {
        return response()->json([
            'data' => $this->directorCandidatesQuery($establishment)
                ->orderBy('name')
                ->get(['users.id', 'users.name', 'users.email', 'users.phone'])
                ->map(fn (User $user): array => [
                    'id' => (string) $user->getKey(),
                    'name' => $user->name,
                    'email' => $user->email,
                    'phone' => $user->phone,
                ]),
        ]);
    }

    public function uploadLogo(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'logo' => ['required', 'file', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
        ]);
        $previousPath = $establishment->logo_path;
        $path = $validated['logo']->store('etablissements/logos', 'public');
        abort_if($path === false, 500, 'Le logo n’a pas pu être stocké.');

        $establishment->update(['logo_path' => $path]);

        if ($previousPath !== null && $previousPath !== $path) {
            Storage::disk('public')->delete($previousPath);
        }

        return $this->resourceResponse($establishment);
    }

    public function deleteLogo(Establishment $establishment): JsonResponse
    {
        if ($establishment->logo_path !== null) {
            Storage::disk('public')->delete($establishment->logo_path);
            $establishment->update(['logo_path' => null]);
        }

        return $this->resourceResponse($establishment);
    }

    public function uploadSeal(Request $request, Establishment $establishment): JsonResponse
    {
        $validated = $request->validate([
            'cachet_signature' => ['required', 'file', 'image', 'mimes:png,webp', 'max:2048'],
        ]);
        $previousPath = $establishment->cachet_signature_path;
        $path = $validated['cachet_signature']->store('etablissements/signatures', 'public');
        abort_if($path === false, 500, 'Le cachet ou la signature n’a pas pu être stocké.');

        $establishment->update(['cachet_signature_path' => $path]);
        if ($previousPath !== null && $previousPath !== $path) {
            Storage::disk('public')->delete($previousPath);
        }

        return $this->resourceResponse($establishment);
    }

    public function deleteSeal(Establishment $establishment): JsonResponse
    {
        if ($establishment->cachet_signature_path !== null) {
            Storage::disk('public')->delete($establishment->cachet_signature_path);
            $establishment->update(['cachet_signature_path' => null]);
        }

        return $this->resourceResponse($establishment);
    }

    /** @return Builder<User> */
    private function directorCandidatesQuery(Establishment $establishment): Builder
    {
        return User::query()
            ->where('is_active', true)
            ->where(function (Builder $query) use ($establishment): void {
                $query->whereExists(function ($membership) use ($establishment): void {
                    $membership->selectRaw('1')
                        ->from('user_establishment_roles')
                        ->whereColumn('user_establishment_roles.user_id', 'users.id')
                        ->where('user_establishment_roles.establishment_id', $establishment->getKey())
                        ->whereNull('user_establishment_roles.revoked_at')
                        ->where(fn ($dates) => $dates->whereNull('user_establishment_roles.valid_from')->orWhere('user_establishment_roles.valid_from', '<=', now()))
                        ->where(fn ($dates) => $dates->whereNull('user_establishment_roles.valid_until')->orWhere('user_establishment_roles.valid_until', '>=', now()));
                })->orWhereExists(function ($membership) use ($establishment): void {
                    $membership->selectRaw('1')
                        ->from('user_organization_roles')
                        ->whereColumn('user_organization_roles.user_id', 'users.id')
                        ->where('user_organization_roles.organization_id', $establishment->organization_id)
                        ->whereNull('user_organization_roles.revoked_at')
                        ->where(fn ($dates) => $dates->whereNull('user_organization_roles.valid_from')->orWhere('user_organization_roles.valid_from', '<=', now()))
                        ->where(fn ($dates) => $dates->whereNull('user_organization_roles.valid_until')->orWhere('user_organization_roles.valid_until', '>=', now()));
                });
            });
    }

    private function resourceResponse(Establishment $establishment): JsonResponse
    {
        $establishment->load([
            'organization:id,name',
            'schoolProfiles' => function (HasMany $query): void {
                $query->latest('id');
            },
            'province:id,name',
            'city:id,name',
            'commune:id,name',
            'quartier:id,name',
        ]);

        return (new EstablishmentResource($establishment))->response();
    }
}
