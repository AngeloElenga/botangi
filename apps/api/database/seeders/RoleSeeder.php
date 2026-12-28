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
                    'org.users.manage',
                    'org.schools.view',
                    'org.schools.manage',
                    'settings.manage',
                    'org.billing.view',
                    'org.billing.manage',
                    'students.view',
                    'students.manage',
                    'guardians.view',
                    'communication.view',
                    'communication.send',
                    'staff.view',
                    'staff.manage',
                    'attendance.view',
                    'attendance.take',
                    'pedagogy.view',
                    'pedagogy.grade',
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
                'name' => 'Directeur d’établissement',
                'scope' => Role::SCOPE_ESTABLISHMENT,
                'description' => 'Gère les paramètres et les dossiers scolaires de son établissement.',
                'permissions' => [
                    'settings.manage',
                    'students.view',
                    'students.manage',
                    'guardians.view',
                    'communication.view',
                    'communication.send',
                    'staff.view',
                    'staff.manage',
                    'attendance.view',
                    'attendance.take',
                    'pedagogy.view',
                    'pedagogy.grade',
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
                'code' => 'establishment.secretary',
                'name' => 'Secrétaire',
                'scope' => Role::SCOPE_ESTABLISHMENT,
                'description' => 'Inscrit les élèves et consulte les dossiers de son établissement.',
                'permissions' => [
                    'students.view',
                    'students.manage',
                    'guardians.view',
                    'communication.view',
                    'staff.view',
                    'attendance.view',
                    'attendance.take',
                    'finance.view',
                    'finance.collect',
                    'expenses.view',
                    'cash.view',
                ],
            ],
            [
                'code' => 'establishment.viewer',
                'name' => 'Consultation scolaire',
                'scope' => Role::SCOPE_ESTABLISHMENT,
                'description' => 'Consulte les élèves, les classes et les responsables de son établissement.',
                'permissions' => [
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
