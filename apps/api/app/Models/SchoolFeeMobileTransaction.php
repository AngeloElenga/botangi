<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['establishment_id', 'student_enrollment_id', 'parent_user_id', 'receipt_id', 'reference', 'idempotency_key', 'request_fingerprint', 'operator', 'payer_phone', 'amount', 'currency', 'settlement_mode', 'gateway_driver', 'gateway_transaction_id', 'status', 'allocation_payload', 'exchange_rate', 'exchange_rate_date', 'exchange_rate_scope', 'remittance_status', 'failure_reason', 'confirmed_at'])]
class SchoolFeeMobileTransaction extends Model
{
    public const OPERATORS = ['MPESA', 'ORANGE_MONEY', 'AIRTEL_MONEY'];

    public const STATUSES = ['INITIEE', 'EN_ATTENTE_CONFIRMATION', 'CONFIRMEE', 'ECHOUEE'];

    public const SETTLEMENT_MODES = ['COLLECTE_BOTANGI', 'MARCHAND_ETABLISSEMENT'];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'allocation_payload' => 'array',
            'exchange_rate' => 'decimal:6',
            'exchange_rate_date' => 'date',
            'confirmed_at' => 'datetime',
        ];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function enrollment(): BelongsTo
    {
        return $this->belongsTo(StudentEnrollment::class, 'student_enrollment_id');
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'parent_user_id');
    }

    public function receipt(): BelongsTo
    {
        return $this->belongsTo(StudentFeePayment::class, 'receipt_id');
    }
}
