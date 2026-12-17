<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $platformRoleIds = DB::table('roles')
            ->where('scope', 'platform')
            ->pluck('id');
        $tenantPermissionIds = DB::table('permissions')
            ->where('code', 'not like', 'platform.%')
            ->pluck('id');

        if ($platformRoleIds->isEmpty() || $tenantPermissionIds->isEmpty()) {
            return;
        }

        DB::table('permission_role')
            ->whereIn('role_id', $platformRoleIds)
            ->whereIn('permission_id', $tenantPermissionIds)
            ->delete();
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Removed grants are intentionally not restored during rollback.
    }
};
