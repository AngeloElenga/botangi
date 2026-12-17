<?php

namespace App\Console\Commands;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class BootstrapPlatformAdminCommand extends Command
{
    protected $signature = 'botangi:bootstrap-admin';

    protected $description = 'Create the first Botangi platform administrator interactively';

    public function handle(): int
    {
        if (DB::table('user_platform_roles')->exists()) {
            $this->error('Un compte possède déjà une affectation plateforme. Utilise la gestion des comptes pour les prochains administrateurs.');

            return self::FAILURE;
        }

        $name = trim((string) $this->ask('Nom complet'));
        $email = Str::lower(trim((string) $this->ask('Adresse e-mail')));
        $password = (string) $this->secret('Mot de passe initial (12 caractères minimum)');
        $passwordConfirmation = (string) $this->secret('Confirmer le mot de passe');

        $validator = Validator::make([
            'name' => $name,
            'email' => $email,
            'password' => $password,
            'password_confirmation' => $passwordConfirmation,
        ], [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email:rfc', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', Password::min(12), 'confirmed'],
        ], [
            'email.unique' => 'Cette adresse e-mail est déjà utilisée.',
            'password.confirmed' => 'Les deux mots de passe ne correspondent pas.',
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->error($message);
            }

            return self::FAILURE;
        }

        if (! $this->confirm('Créer le premier administrateur plateforme maintenant ?')) {
            $this->warn('Création annulée.');

            return self::SUCCESS;
        }

        $validated = $validator->validated();

        DB::transaction(function () use ($validated): void {
            if (DB::table('user_platform_roles')->exists()) {
                throw new \RuntimeException('Une affectation plateforme a été créée pendant cette opération.');
            }

            $role = Role::query()->firstOrCreate(
                [
                    'code' => 'platform.super_admin',
                    'scope' => Role::SCOPE_PLATFORM,
                ],
                [
                    'name' => 'Super administrateur BOTANGI',
                    'description' => 'Rôle initial de gestion de la plateforme Botangi.',
                    'is_system' => true,
                ],
            );

            $permissions = collect([
                [
                    'code' => 'platform.dashboard',
                    'name' => 'Tableau de bord Botangi',
                    'description' => 'Consulter le tableau de bord de la plateforme.',
                ],
                [
                    'code' => 'platform.organizations.manage',
                    'name' => 'Organisations',
                    'description' => 'Gérer les organisations clientes.',
                ],
                [
                    'code' => 'platform.subscriptions.manage',
                    'name' => 'Abonnements',
                    'description' => 'Gérer les abonnements Botangi.',
                ],
                [
                    'code' => 'platform.plans.manage',
                    'name' => 'Gestion des offres BOTANGI',
                    'description' => 'Configurer les offres, prix et durées d’essai BOTANGI.',
                ],
                [
                    'code' => 'platform.exchange-rates.manage',
                    'name' => 'Taux de change BOTANGI',
                    'description' => 'Enregistrer le taux CDF par USD appliqué aux paiements de la plateforme.',
                ],
                [
                    'code' => 'platform.audit.view',
                    'name' => 'Journal d’audit',
                    'description' => 'Consulter le journal d’audit de la plateforme.',
                ],
                [
                    'code' => 'platform.users.manage',
                    'name' => 'Comptes plateforme',
                    'description' => 'Gérer les comptes d’administration Botangi.',
                ],
                [
                    'code' => 'settings.manage',
                    'name' => 'Paramètres des établissements',
                    'description' => 'Gérer les années scolaires et la structure pédagogique des établissements.',
                ],
                [
                    'code' => 'students.view',
                    'name' => 'Consultation scolaire',
                    'description' => 'Consulter les classes et les informations scolaires des établissements.',
                ],
                [
                    'code' => 'students.manage',
                    'name' => 'Gestion des élèves',
                    'description' => 'Créer les dossiers des élèves et valider leur inscription dans les établissements.',
                ],
                [
                    'code' => 'guardians.view',
                    'name' => 'Consultation des parents',
                    'description' => 'Consulter les responsables liés aux élèves des établissements.',
                ],
            ])->map(fn (array $permission): Permission => Permission::query()->firstOrCreate(
                ['code' => $permission['code']],
                [
                    'name' => $permission['name'],
                    'description' => $permission['description'],
                ],
            ));

            $role->permissions()->sync($permissions->pluck('id')->all());

            $user = User::query()->create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'password' => $validated['password'],
            ]);

            $user->platformRoles()->attach($role->getKey(), [
                'valid_from' => now(),
            ]);
        });

        $this->info('Le premier administrateur Botangi a été créé. Le mot de passe n’a pas été affiché.');

        return self::SUCCESS;
    }
}
