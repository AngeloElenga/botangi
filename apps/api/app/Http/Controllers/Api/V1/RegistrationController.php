<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Establishment;
use App\Models\EstablishmentSubscription;
use App\Models\Organization;
use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Services\EstablishmentLocation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class RegistrationController extends Controller
{
    public function plans(): JsonResponse
    {
        return response()->json([
            'data' => SubscriptionPlan::query()
                ->where('is_active', true)
                ->orderBy('amount')
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'description', 'amount', 'currency', 'billing_interval', 'trial_days'])
                ->map(fn (SubscriptionPlan $plan): array => [
                    'id' => (string) $plan->getKey(),
                    'code' => $plan->code,
                    'name' => $plan->name,
                    'description' => $plan->description,
                    'amount' => $plan->amount,
                    'currency' => $plan->currency,
                    'billing_interval' => $plan->billing_interval,
                    'trial_days' => $plan->trial_days,
                ]),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate(array_merge([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email:rfc', 'max:255', 'unique:users,email'],
            'phone' => ['required', 'string', 'max:18', 'regex:/^\\+?[0-9][0-9 () .-]{7,17}$/', 'unique:users,phone'],
            'password' => ['required', 'string', Password::min(12), 'confirmed'],
            'organization_name' => ['required', 'string', 'max:255'],
            'establishment_name' => ['required', 'string', 'max:255'],
            'plan_id' => ['nullable', 'integer', 'exists:subscription_plans,id'],
        ], EstablishmentLocation::rules($request)));

        $email = Str::lower(trim($validated['email']));

        if (User::query()->whereRaw('LOWER(email) = ?', [$email])->exists()) {
            throw ValidationException::withMessages([
                'email' => ['Cette adresse e-mail est déjà utilisée.'],
            ]);
        }

        $planQuery = SubscriptionPlan::query()->where('is_active', true);
        $plan = isset($validated['plan_id'])
            ? $planQuery->whereKey($validated['plan_id'])->first()
            : $planQuery->where('code', 'decouverte')->first();

        if (! $plan instanceof SubscriptionPlan) {
            throw ValidationException::withMessages([
                'plan_id' => ['Aucune offre active ne peut être sélectionnée. Contactez BOTANGI.'],
            ]);
        }

        $organizationManager = Role::query()
            ->where('scope', Role::SCOPE_ORGANIZATION)
            ->where('code', 'organization.manager')
            ->first();

        if (! $organizationManager instanceof Role) {
            return response()->json([
                'message' => 'Les rôles de base ne sont pas encore initialisés. Contactez BOTANGI.',
            ], Response::HTTP_SERVICE_UNAVAILABLE);
        }

        $user = DB::transaction(function () use ($email, $organizationManager, $plan, $validated): User {
            if (User::query()->whereRaw('LOWER(email) = ?', [$email])->lockForUpdate()->exists()) {
                throw ValidationException::withMessages([
                    'email' => ['Cette adresse e-mail est déjà utilisée.'],
                ]);
            }

            $user = User::query()->create([
                'name' => trim($validated['name']),
                'email' => $email,
                'phone' => trim($validated['phone']),
                'password' => $validated['password'],
                'requires_email_verification' => true,
            ]);
            $organization = Organization::query()->create([
                'name' => trim($validated['organization_name']),
            ]);
            $establishment = Establishment::query()->create([
                'organization_id' => $organization->getKey(),
                'name' => trim($validated['establishment_name']),
                'matricule_prefix' => $this->matriculePrefix($validated['establishment_name']),
                'directeur_user_id' => $user->getKey(),
                'directeur_nom' => trim($validated['name']),
                'telephone' => $user->phone,
                'email' => $email,
            ] + EstablishmentLocation::values($validated));

            $user->organizationRoles()->attach($organizationManager->getKey(), [
                'organization_id' => $organization->getKey(),
                'valid_from' => now(),
            ]);

            EstablishmentSubscription::query()->create([
                'establishment_id' => $establishment->getKey(),
                'subscription_plan_id' => $plan->getKey(),
                'trial_days' => $plan->trial_days,
                'status' => 'pending_verification',
            ]);

            return $user;
        });

        $user->sendEmailVerificationNotification();

        return response()->json([
            'message' => 'Votre espace a été créé. Confirmez votre adresse e-mail pour démarrer l’essai gratuit.',
            'email' => $user->email,
        ], Response::HTTP_CREATED);
    }

    private function matriculePrefix(string $establishmentName): string
    {
        $words = preg_split('/\s+/', trim(Str::ascii($establishmentName))) ?: [];
        $words = array_values(array_filter($words, fn (string $word): bool => preg_match('/[A-Za-z]/', $word) === 1));

        if (count($words) >= 3) {
            $letters = implode('', array_map(fn (string $word): string => substr($word, 0, 1), array_slice($words, 0, 4)));
        } elseif (count($words) === 2) {
            $letters = substr($words[0], 0, 1).substr($words[1], 0, 2);
        } else {
            $letters = substr($words[0] ?? 'ETB', 0, 3);
        }

        $letters = preg_replace('/[^A-Z]/', '', Str::upper($letters)) ?? '';
        $letters = str_pad(substr($letters, 0, 4), 3, 'E');

        return substr($letters, 0, 4);
    }
}
