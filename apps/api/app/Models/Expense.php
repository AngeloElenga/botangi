<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['establishment_id', 'expense_category_id', 'reference', 'description', 'beneficiary', 'amount', 'currency', 'expense_date', 'status', 'paid_amount', 'attachment_path', 'attachment_name', 'created_by_user_id', 'submitted_at', 'approved_at', 'approved_by_user_id'])]
class Expense extends Model
{
    public const STATUS_DRAFT = 'brouillon';

    public const STATUS_PENDING = 'en_attente';

    public const STATUS_APPROVED = 'approuvee';

    public const STATUS_REJECTED = 'rejetee';

    public const STATUS_PARTIALLY_PAID = 'partiellement_payee';

    public const STATUS_PAID = 'payee';

    public const STATUS_CANCELLED = 'annulee';

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'paid_amount' => 'decimal:2',
            'expense_date' => 'date',
            'submitted_at' => 'datetime',
            'approved_at' => 'datetime',
        ];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by_user_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(ExpenseEvent::class)->orderBy('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(ExpensePayment::class);
    }
}
