<?php

namespace App\Models;

use Database\Factories\StudentFeeChargeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['establishment_id', 'school_year_id', 'school_fee_id', 'fee_installment_id', 'student_id', 'student_enrollment_id', 'amount', 'discount', 'currency', 'superseded_at'])]
class StudentFeeCharge extends Model
{
    /** @use HasFactory<StudentFeeChargeFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'discount' => 'decimal:2',
            'superseded_at' => 'datetime',
        ];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    public function schoolFee(): BelongsTo
    {
        return $this->belongsTo(SchoolFee::class);
    }

    public function installment(): BelongsTo
    {
        return $this->belongsTo(FeeInstallment::class, 'fee_installment_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function enrollment(): BelongsTo
    {
        return $this->belongsTo(StudentEnrollment::class, 'student_enrollment_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(StudentFeePayment::class);
    }

    public function paymentAllocations(): HasMany
    {
        return $this->hasMany(StudentFeePaymentAllocation::class);
    }

    public function adjustments(): HasMany
    {
        return $this->hasMany(StudentFeeChargeAdjustment::class)->orderBy('created_at')->orderBy('id');
    }
}
