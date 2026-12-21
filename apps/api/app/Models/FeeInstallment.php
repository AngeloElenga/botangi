<?php

namespace App\Models;

use Database\Factories\FeeInstallmentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['school_fee_id', 'academic_period_id', 'label', 'position', 'amount', 'due_date'])]
class FeeInstallment extends Model
{
    /** @use HasFactory<FeeInstallmentFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['position' => 'integer', 'amount' => 'decimal:2', 'due_date' => 'date'];
    }

    public function schoolFee(): BelongsTo
    {
        return $this->belongsTo(SchoolFee::class);
    }

    public function academicPeriod(): BelongsTo
    {
        return $this->belongsTo(AcademicPeriod::class);
    }

    public function studentFeeCharges(): HasMany
    {
        return $this->hasMany(StudentFeeCharge::class);
    }
}
