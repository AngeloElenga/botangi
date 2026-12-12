<?php

namespace Tests\Feature\Api\V1\Platform;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

abstract class PlatformApiTestCase extends TestCase
{
    use LazilyRefreshDatabase;

    protected function connecterAdministrateurAvec(string $permissionCode): User
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::factory()->create(['scope' => Role::SCOPE_PLATFORM]);
        $permission = Permission::factory()->create(['code' => $permissionCode]);

        $role->permissions()->attach($permission);
        $user->platformRoles()->attach($role, [
            'valid_from' => now()->subMinute(),
            'valid_until' => null,
            'revoked_at' => null,
        ]);

        $this->actingAs($user, 'sanctum');

        return $user;
    }
}
