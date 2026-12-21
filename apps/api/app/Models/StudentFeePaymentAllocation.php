<?php

namespace App\Models;

use Database\Factories\StudentFeePaymentAllocationFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['student_fee_payment_id', 'student_fee_charge_id', 'amount_applied', 'currency_applied'])]
class StudentFeePaymentAllocation extends Model
{
    /** @use HasFactory<StudentFeePaymentAllocationFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['amount_applied' => 'decimal:2'];
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(StudentFeePayment::class, 'student_fee_payment_id');
    }

    public function charge(): BelongsTo
    {
        return $this->belongsTo(StudentFeeCharge::class, 'student_fee_charge_id');
    }
}
