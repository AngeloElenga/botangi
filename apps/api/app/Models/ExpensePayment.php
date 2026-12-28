<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['expense_id', 'cashbox_id', 'amount_received', 'currency_received', 'amount_applied', 'currency_applied', 'exchange_rate', 'exchange_rate_date', 'exchange_rate_scope', 'idempotency_key', 'request_fingerprint', 'recorded_by_user_id', 'paid_at'])]
class ExpensePayment extends Model
{
    protected function casts(): array
    {
        return [
            'amount_received' => 'decimal:2',
            'amount_applied' => 'decimal:2',
            'exchange_rate' => 'decimal:6',
            'exchange_rate_date' => 'date',
            'paid_at' => 'datetime',
        ];
    }

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }

    public function cashbox(): BelongsTo
    {
        return $this->belongsTo(Cashbox::class);
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by_user_id');
    }

    public function cashMovement(): HasOne
    {
        return $this->hasOne(CashMovement::class);
    }
}
