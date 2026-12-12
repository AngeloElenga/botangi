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
                'code' => 'guardians.view',
                'name' => 'Consulter les parents et tuteurs',
                'description' => 'Consulter les responsables liés aux élèves de l’établissement.',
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
            $platformAdministratorRole->permissions()->syncWithoutDetaching($permissions->pluck('id')->all());
        }
    }
}
