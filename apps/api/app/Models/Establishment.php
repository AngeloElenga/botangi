<?php

namespace App\Models;

use App\Services\EstablishmentCodeGenerator;
use Database\Factories\EstablishmentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['organization_id', 'name', 'timezone', 'matricule_prefix'])]
class Establishment extends Model
{
    /** @use HasFactory<EstablishmentFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::created(function (self $establishment): void {
            if ($establishment->code !== null) {
                return;
            }

            $establishment->forceFill([
                'code' => EstablishmentCodeGenerator::generate($establishment->name, $establishment->getKey()),
            ])->saveQuietly();
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function schoolProfiles(): HasMany
    {
        return $this->hasMany(EstablishmentProfile::class);
    }

    public function schoolYears(): HasMany
    {
        return $this->hasMany(SchoolYear::class);
    }

    public function students(): HasMany
    {
        return $this->hasMany(Student::class);
    }

    public function studentEnrollments(): HasMany
    {
        return $this->hasMany(StudentEnrollment::class);
    }

    public function studentMatriculeCounters(): HasMany
    {
        return $this->hasMany(StudentMatriculeCounter::class);
    }

    public function classrooms(): HasMany
    {
        return $this->hasMany(Classroom::class);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(EstablishmentSubscription::class);
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'user_establishment_roles')
            ->withPivot(['role_id', 'assigned_by_user_id', 'valid_from', 'valid_until', 'revoked_at', 'revoked_by_user_id'])
            ->withTimestamps();
    }
}
