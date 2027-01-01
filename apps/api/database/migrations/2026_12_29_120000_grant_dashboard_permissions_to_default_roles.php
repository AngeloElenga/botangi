<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Add dashboard permissions to existing standard roles without replacing
     * any permissions an administrator may already have assigned.
     */
    public function up(): void
    {
        $now = now();
        $definitions = [
            'school.dashboard' => [
                'name' => 'Consulter le tableau de bord de l’établissement',
                'description' => 'Consulter les indicateurs autorisés de son établissement.',
                'roles' => [
                    ['scope' => 'establishment', 'code' => 'establishment.director'],
                    ['scope' => 'establishment', 'code' => 'establishment.secretary'],
                    ['scope' => 'establishment', 'code' => 'establishment.viewer'],
                ],
            ],
            'org.dashboard' => [
                'name' => 'Consulter le tableau de bord de l’organisation',
                'description' => 'Consulter les indicateurs consolidés des établissements de son organisation.',
                'roles' => [
                    ['scope' => 'organization', 'code' => 'organization.manager'],
                ],
            ],
        ];

        foreach ($definitions as $code => $definition) {
            DB::table('permissions')->updateOrInsert(
                ['code' => $code],
                [
                    'name' => $definition['name'],
                    'description' => $definition['description'],
                    'updated_at' => $now,
                    'created_at' => $now,
                ],
            );

            $permissionId = DB::table('permissions')->where('code', $code)->value('id');

            foreach ($definition['roles'] as $roleDefinition) {
                $roleId = DB::table('roles')
                    ->where('scope', $roleDefinition['scope'])
                    ->where('code', $roleDefinition['code'])
                    ->value('id');

                if ($roleId !== null) {
                    DB::table('permission_role')->insertOrIgnore([
                        'role_id' => $roleId,
                        'permission_id' => $permissionId,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        $permissionIds = DB::table('permissions')
            ->whereIn('code', ['school.dashboard', 'org.dashboard'])
            ->pluck('id');

        DB::table('permission_role')->whereIn('permission_id', $permissionIds)->delete();
        DB::table('permissions')->whereIn('id', $permissionIds)->delete();
    }
};
