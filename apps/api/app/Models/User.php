<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Auth\MustVerifyEmail as MustVerifyEmailTrait;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'phone', 'phone_verified_at', 'password', 'requires_email_verification', 'requires_password_setup'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, MustVerifyEmailTrait, Notifiable;

    public function platformRoles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_platform_roles')
            ->withPivot(['assigned_by_user_id', 'valid_from', 'valid_until', 'revoked_at', 'revoked_by_user_id'])
            ->withTimestamps();
    }

    public function organizationRoles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_organization_roles')
            ->withPivot(['organization_id', 'assigned_by_user_id', 'valid_from', 'valid_until', 'revoked_at', 'revoked_by_user_id'])
            ->withTimestamps();
    }

    public function establishmentRoles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_establishment_roles')
            ->withPivot(['establishment_id', 'staff_member_id', 'assigned_by_user_id', 'valid_from', 'valid_until', 'revoked_at', 'revoked_by_user_id'])
            ->withTimestamps();
    }

    public function organizations(): BelongsToMany
    {
        return $this->belongsToMany(Organization::class, 'user_organization_roles')
            ->withPivot(['role_id', 'assigned_by_user_id', 'valid_from', 'valid_until', 'revoked_at', 'revoked_by_user_id'])
            ->withTimestamps();
    }

    public function establishments(): BelongsToMany
    {
        return $this->belongsToMany(Establishment::class, 'user_establishment_roles')
            ->withPivot(['role_id', 'assigned_by_user_id', 'valid_from', 'valid_until', 'revoked_at', 'revoked_by_user_id'])
            ->withTimestamps();
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'requires_email_verification' => 'boolean',
            'requires_password_setup' => 'boolean',
        ];
    }
}
