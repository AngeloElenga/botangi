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
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable([
    'organization_id', 'name', 'timezone', 'matricule_prefix',
    'province_id', 'city_id', 'commune_id', 'quartier_id', 'locality', 'commune_name', 'quartier_name', 'address',
])]
class Establishment extends Model
{
    /** @use HasFactory<EstablishmentFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::created(function (self $establishment): void {
            if ($establishment->code === null) {
                $establishment->forceFill([
                    'code' => EstablishmentCodeGenerator::generate($establishment->name, $establishment->getKey()),
                ])->saveQuietly();
            }

            ExpenseCategory::ensureStandardFor($establishment);
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function province(): BelongsTo
    {
        return $this->belongsTo(Province::class);
    }

    public function city(): BelongsTo
    {
        return $this->belongsTo(City::class);
    }

    public function commune(): BelongsTo
    {
        return $this->belongsTo(Commune::class);
    }

    public function quartier(): BelongsTo
    {
        return $this->belongsTo(Quartier::class);
    }

    public function schoolProfiles(): HasMany
    {
        return $this->hasMany(EstablishmentProfile::class);
    }

    public function schoolYears(): HasMany
    {
        return $this->hasMany(SchoolYear::class);
    }

    public function academicEvaluations(): HasMany
    {
        return $this->hasMany(AcademicEvaluation::class);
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

    public function staffFunctions(): HasMany
    {
        return $this->hasMany(StaffFunction::class);
    }

    public function staffMembers(): HasMany
    {
        return $this->hasMany(StaffMember::class);
    }

    public function studentAttendances(): HasMany
    {
        return $this->hasMany(StudentAttendance::class);
    }

    public function staffPresences(): HasMany
    {
        return $this->hasMany(StaffPresence::class);
    }

    public function staffMatriculeCounters(): HasMany
    {
        return $this->hasMany(StaffMatriculeCounter::class);
    }

    public function classrooms(): HasMany
    {
        return $this->hasMany(Classroom::class);
    }

    public function exchangeRates(): HasMany
    {
        return $this->hasMany(EstablishmentExchangeRate::class);
    }

    public function schoolFees(): HasMany
    {
        return $this->hasMany(SchoolFee::class);
    }

    public function studentFeeCharges(): HasMany
    {
        return $this->hasMany(StudentFeeCharge::class);
    }

    public function studentFeePayments(): HasMany
    {
        return $this->hasMany(StudentFeePayment::class);
    }

    public function derogations(): HasMany
    {
        return $this->hasMany(Derogation::class);
    }

    public function schoolFeeMobilePaymentSetting(): HasOne
    {
        return $this->hasOne(SchoolFeeMobilePaymentSetting::class);
    }

    public function schoolFeeMobileTransactions(): HasMany
    {
        return $this->hasMany(SchoolFeeMobileTransaction::class);
    }

    public function announcements(): HasMany
    {
        return $this->hasMany(SchoolAnnouncement::class);
    }

    public function cashboxes(): HasMany
    {
        return $this->hasMany(Cashbox::class);
    }

    public function cashMovements(): HasMany
    {
        return $this->hasMany(CashMovement::class);
    }

    public function cashClosures(): HasMany
    {
        return $this->hasMany(CashClosure::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function expenseCategories(): HasMany
    {
        return $this->hasMany(ExpenseCategory::class);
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
