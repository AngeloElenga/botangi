<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use LogicException;

#[Fillable(['student_fee_charge_id', 'entry_type', 'amount', 'reason', 'created_by_user_id', 'reversal_of_discount_id', 'created_at'])]
class StudentFeeChargeAdjustment extends Model
{
    public $timestamps = false;

    protected static function booted(): void
    {
        static::updating(fn (): never => throw new LogicException('Une écriture de réduction est immuable. Ajoutez une écriture inverse pour la corriger.'));
        static::deleting(fn (): never => throw new LogicException('Une écriture de réduction est immuable et ne peut pas être supprimée.'));
    }

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'created_at' => 'datetime',
        ];
    }

    public function charge(): BelongsTo
    {
        return $this->belongsTo(StudentFeeCharge::class, 'student_fee_charge_id');
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function originalDiscount(): BelongsTo
    {
        return $this->belongsTo(self::class, 'reversal_of_discount_id');
    }

    public function reversal(): HasOne
    {
        return $this->hasOne(self::class, 'reversal_of_discount_id');
    }
}
