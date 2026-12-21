<?php

namespace App\Models;

use Database\Factories\SchoolFeeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['establishment_id', 'school_year_id', 'fee_category_id', 'category_label', 'label', 'amount', 'currency', 'frequency', 'period_key', 'period_label', 'idempotency_key', 'request_fingerprint', 'created_by_user_id'])]
class SchoolFee extends Model
{
    /** @use HasFactory<SchoolFeeFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['amount' => 'decimal:2'];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function schoolYear(): BelongsTo
    {
        return $this->belongsTo(SchoolYear::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(FeeCategory::class, 'fee_category_id');
    }

    public function charges(): HasMany
    {
        return $this->hasMany(StudentFeeCharge::class)->whereNull('superseded_at');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(StudentFeePayment::class);
    }

    public function installments(): HasMany
    {
        return $this->hasMany(FeeInstallment::class)->orderBy('position');
    }

    public function targets(): HasMany
    {
        return $this->hasMany(SchoolFeeTarget::class);
    }
}
