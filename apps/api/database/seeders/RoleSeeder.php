<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    /**
     * Seed the standard organization and establishment roles.
     */
    public function run(): void
    {
        $definitions = [
            [
                'code' => 'organization.manager',
                'name' => 'Gestionnaire d’organisation',
                'scope' => Role::SCOPE_ORGANIZATION,
                'description' => 'Gère les établissements et les accès de son organisation.',
                'permissions' => [
                    'org.dashboard',
                    'org.users.manage',
                    'org.schools.view',
                    'org.schools.manage',
                    'settings.manage',
                    'org.billing.view',
                    'org.billing.manage',
                    'students.view',
                    'students.manage',
                    'classes.manage',
                    'guardians.view',
                    'communication.view',
                    'communication.send',
                    'staff.view',
                    'staff.manage',
                    'attendance.view',
                    'attendance.take',
                    'pedagogy.view',
                    'pedagogy.grade',
                    'pedagogy.manage',
                    'pedagogy.validate',
                    'reports.view',
                    'staff.presence',
                    'finance.view',
                    'finance.manage',
                    'finance.collect',
                    'finance.cancel',
                    'expenses.view',
                    'expenses.create',
                    'expenses.approve',
                    'expenses.pay',
                    'cash.view',
                    'cash.manage',
                ],
            ],
            [
                'code' => 'establishment.director',
                'name' => 'Propriétaire / Chef d’établissement',
                'scope' => Role::SCOPE_ESTABLISHMENT,
                'description' => 'Gère les paramètres et les dossiers scolaires de son établissement.',
                'permissions' => [
                    'school.dashboard',
                    'settings.manage',
                    'students.view',
                    'students.manage',
                    'classes.manage',
                    'guardians.view',
                    'communication.view',
                    'communication.send',
                    'staff.view',
                    'staff.manage',
                    'attendance.view',
                    'attendance.take',
                    'pedagogy.view',
                    'pedagogy.grade',
                    'pedagogy.manage',
                    'pedagogy.validate',
                    'reports.view',
                    'staff.presence',
                    'finance.view',
                    'finance.manage',
                    'finance.collect',
                    'finance.cancel',
                    'expenses.view',
                    'expenses.create',
                    'expenses.approve',
                    'expenses.pay',
                    'cash.view',
                    'cash.manage',
                ],
            ],
            [
                'code' => 'establishment.prefect',
                'name' => 'Préfet des études / Directeur pédagogique',
                'scope' => Role::SCOPE_ESTABLISHMENT,
                'description' => 'Gère les classes, les cours, les présences, les notes, les bulletins et les communiqués, sans accès aux finances.',
                'permissions' => [
                    'school.dashboard',
                    'students.view',
                    'classes.manage',
                    'guardians.view',
                    'communication.view',
                    'communication.send',
                    'staff.view',
                    'attendance.view',
                    'attendance.take',
                    'pedagogy.view',
                    'pedagogy.manage',
                    'pedagogy.grade',
                    'pedagogy.validate',
                    'reports.view',
                ],
            ],
            [
                'code' => 'establishment.accountant',
                'name' => 'Comptable / Caissier',
                'scope' => Role::SCOPE_ESTABLISHMENT,
                'description' => 'Gère les frais, encaissements, reçus, dépenses et caisses USD/CDF, sans accès à la pédagogie.',
                'permissions' => [
                    'school.dashboard',
                    'students.view',
                    'finance.view',
                    'finance.manage',
                    'finance.collect',
                    'finance.cancel',
                    'expenses.view',
                    'expenses.create',
                    'expenses.approve',
                    'expenses.pay',
                    'cash.view',
                    'cash.manage',
                    'reports.view',
                ],
            ],
            [
                'code' => 'establishment.secretary',
                'name' => 'Secrétaire',
                'scope' => Role::SCOPE_ESTABLISHMENT,
                'description' => 'Inscrit les élèves et consulte les dossiers de son établissement.',
                'permissions' => [
                    'school.dashboard',
                    'students.view',
                    'students.manage',
                    'guardians.view',
                    'communication.view',
                    'communication.send',
                    'staff.view',
                    'attendance.view',
                ],
            ],
            [
                'code' => 'establishment.teacher',
                'name' => 'Enseignant / Professeur',
                'scope' => Role::SCOPE_ESTABLISHMENT,
                'description' => 'Saisit les présences et notes uniquement pour les classes et cours qui lui sont affectés.',
                'permissions' => [
                    'school.dashboard',
                    'attendance.view',
                    'attendance.take',
                    'pedagogy.view',
                    'pedagogy.grade',
                ],
            ],
            [
                'code' => 'establishment.viewer',
                'name' => 'Consultation scolaire',
                'scope' => Role::SCOPE_ESTABLISHMENT,
                'description' => 'Consulte les élèves, les classes et les responsables de son établissement.',
                'permissions' => [
                    'school.dashboard',
                    'students.view',
                    'guardians.view',
                    'communication.view',
                    'staff.view',
                    'attendance.view',
                    'pedagogy.view',
                    'finance.view',
                    'expenses.view',
                    'cash.view',
                ],
            ],
        ];

        foreach ($definitions as $definition) {
            $permissionIds = Permission::query()
                ->whereIn('code', $definition['permissions'])
                ->pluck('id')
                ->all();

            $role = Role::query()->updateOrCreate(
                ['scope' => $definition['scope'], 'code' => $definition['code']],
                [
                    'name' => $definition['name'],
                    'description' => $definition['description'],
                    'is_system' => true,
                ],
            );

            $role->permissions()->sync($permissionIds);
        }
    }
}
