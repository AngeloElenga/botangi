<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = collect([
            [
                'code' => 'school.dashboard',
                'name' => 'Consulter le tableau de bord de l’établissement',
                'description' => 'Consulter les indicateurs autorisés de son établissement.',
            ],
            [
                'code' => 'org.dashboard',
                'name' => 'Consulter le tableau de bord de l’organisation',
                'description' => 'Consulter les indicateurs consolidés des établissements de son organisation.',
            ],
            [
                'code' => 'settings.manage',
                'name' => 'Gérer les paramètres de l’établissement',
                'description' => 'Configurer les années scolaires et la structure pédagogique de l’établissement.',
            ],
            [
                'code' => 'students.view',
                'name' => 'Consulter les classes et les élèves',
                'description' => 'Consulter les informations scolaires de l’établissement.',
            ],
            [
                'code' => 'students.manage',
                'name' => 'Gérer les élèves et les inscriptions',
                'description' => 'Créer les dossiers des élèves et valider leur inscription dans l’établissement.',
            ],
            [
                'code' => 'staff.view',
                'name' => 'Consulter le personnel',
                'description' => 'Consulter les dossiers des membres du personnel de l’établissement.',
            ],
            [
                'code' => 'staff.manage',
                'name' => 'Gérer le personnel',
                'description' => 'Créer et mettre à jour les dossiers et fonctions du personnel de l’établissement.',
            ],
            [
                'code' => 'attendance.view',
                'name' => 'Consulter les présences',
                'description' => 'Consulter les appels, les absences et les tableaux de présence de l’établissement.',
            ],
            [
                'code' => 'pedagogy.view',
                'name' => 'Consulter les évaluations et notes',
                'description' => 'Consulter les évaluations et leurs résultats dans l’établissement.',
            ],
            [
                'code' => 'pedagogy.grade',
                'name' => 'Gérer les évaluations et notes',
                'description' => 'Créer les évaluations, saisir les notes et valider les grilles.',
            ],
            [
                'code' => 'pedagogy.manage',
                'name' => 'Configurer les cours et évaluations',
                'description' => 'Créer et organiser les cours et les évaluations de l’établissement.',
            ],
            [
                'code' => 'pedagogy.validate',
                'name' => 'Valider les notes',
                'description' => 'Valider les grilles de notes préparées pour les classes autorisées.',
            ],
            [
                'code' => 'classes.manage',
                'name' => 'Gérer les classes',
                'description' => 'Créer et modifier les classes de l’année scolaire.',
            ],
            [
                'code' => 'attendance.take',
                'name' => 'Enregistrer les présences',
                'description' => 'Faire l’appel et traiter les justificatifs de présence de l’établissement.',
            ],
            [
                'code' => 'staff.presence',
                'name' => 'Pointer le personnel',
                'description' => 'Enregistrer les arrivées, départs et statuts de présence du personnel.',
            ],
            [
                'code' => 'finance.view',
                'name' => 'Consulter les finances scolaires',
                'description' => 'Consulter les frais, paiements et soldes de l’établissement.',
            ],
            [
                'code' => 'finance.manage',
                'name' => 'Gérer les paramètres financiers',
                'description' => 'Créer les frais scolaires et configurer le taux de change de l’établissement.',
            ],
            [
                'code' => 'finance.collect',
                'name' => 'Enregistrer les paiements scolaires',
                'description' => 'Encaisser les frais et délivrer des reçus aux élèves.',
            ],
            [
                'code' => 'finance.cancel',
                'name' => 'Annuler un paiement scolaire',
                'description' => 'Annuler un paiement avec un motif obligatoire.',
            ],
            [
                'code' => 'expenses.view',
                'name' => 'Consulter les dépenses',
                'description' => 'Consulter les dépenses de l’établissement.',
            ],
            [
                'code' => 'expenses.create',
                'name' => 'Créer les dépenses',
                'description' => 'Créer et soumettre des dépenses à approbation.',
            ],
            [
                'code' => 'expenses.approve',
                'name' => 'Approuver les dépenses',
                'description' => 'Approuver ou rejeter les dépenses soumises.',
            ],
            [
                'code' => 'expenses.pay',
                'name' => 'Payer les dépenses',
                'description' => 'Régler une dépense approuvée depuis une caisse.',
            ],
            [
                'code' => 'cash.view',
                'name' => 'Consulter la caisse',
                'description' => 'Consulter les soldes et mouvements de caisse.',
            ],
            [
                'code' => 'cash.manage',
                'name' => 'Gérer la caisse',
                'description' => 'Ouvrir et clôturer les caisses de l’établissement.',
            ],           [
                'code' => 'guardians.view',
                'name' => 'Consulter les parents et tuteurs',
                'description' => 'Consulter les responsables liés aux élèves de l’établissement.',
            ],
            [
                'code' => 'communication.view',
                'name' => 'Consulter les communiqués',
                'description' => 'Consulter les communiqués publiés pour l’établissement.',
            ],
            [
                'code' => 'communication.send',
                'name' => 'Publier les communiqués',
                'description' => 'Publier des communiqués dans l’espace Botangi de l’établissement.',
            ],
            [
                'code' => 'reports.view',
                'name' => 'Consulter les rapports',
                'description' => 'Consulter les rapports de l’établissement autorisés par le rôle.',
            ],
            [
                'code' => 'org.users.manage',
                'name' => 'Gérer les utilisateurs de l’organisation',
                'description' => 'Attribuer des rôles aux utilisateurs de l’organisation.',
            ],
            [
                'code' => 'org.schools.view',
                'name' => 'Consulter les établissements',
                'description' => 'Consulter les établissements d’une organisation.',
            ],
            [
                'code' => 'org.schools.manage',
                'name' => 'Gérer les établissements',
                'description' => 'Gérer les établissements d’une organisation.',
            ],
            [
                'code' => 'org.billing.view',
                'name' => 'Consulter l’abonnement BOTANGI',
                'description' => 'Consulter l’essai, l’abonnement et les règlements BOTANGI de l’organisation.',
            ],
            [
                'code' => 'org.billing.manage',
                'name' => 'Gérer l’abonnement BOTANGI',
                'description' => 'Démarrer un paiement de l’abonnement BOTANGI de l’organisation.',
            ],
            [
                'code' => 'platform.exchange-rates.manage',
                'name' => 'Gérer le taux de change BOTANGI',
                'description' => 'Enregistrer le taux CDF par USD appliqué aux paiements de la plateforme.',
            ],
            [
                'code' => 'platform.plans.manage',
                'name' => 'Gérer les offres BOTANGI',
                'description' => 'Configurer les offres, prix et durées d’essai BOTANGI.',
            ],
        ])->map(fn (array $permission): Permission => Permission::query()->firstOrCreate(
            ['code' => $permission['code']],
            [
                'name' => $permission['name'],
                'description' => $permission['description'],
            ],
        ));

        $platformAdministratorRole = Role::query()
            ->where('code', 'platform.super_admin')
            ->first();

        if ($platformAdministratorRole !== null) {
            $tenantPermissionIds = $permissions
                ->reject(fn (Permission $permission): bool => str_starts_with($permission->code, 'platform.'))
                ->pluck('id')
                ->all();
            $platformPermissionIds = $permissions
                ->filter(fn (Permission $permission): bool => str_starts_with($permission->code, 'platform.'))
                ->pluck('id')
                ->all();

            $platformAdministratorRole->permissions()->detach($tenantPermissionIds);
            $platformAdministratorRole->permissions()->syncWithoutDetaching($platformPermissionIds);
        }

        $pedagogyPermissions = $permissions
            ->whereIn('code', ['pedagogy.view', 'pedagogy.grade'])
            ->keyBy('code');
        foreach ([
            'organization.manager' => ['pedagogy.view', 'pedagogy.grade'],
            'establishment.director' => ['pedagogy.view', 'pedagogy.grade'],
            'establishment.viewer' => ['pedagogy.view'],
        ] as $roleCode => $permissionCodes) {
            $role = Role::query()->where('code', $roleCode)->first();
            if ($role !== null) {
                $role->permissions()->syncWithoutDetaching(
                    collect($permissionCodes)->map(fn (string $code): ?int => $pedagogyPermissions->get($code)?->getKey())
                        ->filter()
                        ->all(),
                );
            }
        }
    }
}
