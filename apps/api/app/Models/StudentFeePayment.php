<?php

namespace App\Models;

use Database\Factories\StudentFeePaymentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['establishment_id', 'school_year_id', 'school_fee_id', 'student_fee_charge_id', 'student_id', 'student_name_snapshot', 'student_matricule_snapshot', 'class_name_snapshot', 'cashbox_id', 'receipt_no', 'receipt_sequence', 'idempotency_key', 'request_fingerprint', 'amount_received', 'currency_received', 'amount_applied', 'currency_applied', 'exchange_rate', 'exchange_rate_date', 'exchange_rate_scope', 'channel', 'reference', 'status', 'paid_at', 'recorded_by_user_id', 'cancelled_at', 'cancelled_by_user_id', 'cancel_reason'])]
class StudentFeePayment extends Model
{
    public const STATUSES = ['valide', 'annule'];

    public const CHANNELS = ['especes', 'banque', 'mobile_money'];

    /** @use HasFactory<StudentFeePaymentFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'amount_received' => 'decimal:2',
            'amount_applied' => 'decimal:2',
            'exchange_rate' => 'decimal:6',
            'receipt_sequence' => 'integer',
            'exchange_rate_date' => 'date',
            'paid_at' => 'datetime',
            'cancelled_at' => 'datetime',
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

    public function charge(): BelongsTo
    {
        return $this->belongsTo(StudentFeeCharge::class, 'student_fee_charge_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function cashbox(): BelongsTo
    {
        return $this->belongsTo(Cashbox::class);
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(StudentFeePaymentAllocation::class);
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by_user_id');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by_user_id');
    }
}
