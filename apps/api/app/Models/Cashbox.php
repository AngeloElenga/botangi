<?php

namespace App\Models;

use Database\Factories\CashboxFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['establishment_id', 'name', 'channel', 'currency', 'status', 'opening_balance', 'opened_at', 'closed_at', 'last_counted_balance', 'created_by_user_id'])]
class Cashbox extends Model
{
    /** @use HasFactory<CashboxFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'opening_balance' => 'decimal:2',
            'last_counted_balance' => 'decimal:2',
            'opened_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public function establishment(): BelongsTo
    {
        return $this->belongsTo(Establishment::class);
    }

    public function movements(): HasMany
    {
        return $this->hasMany(CashMovement::class);
    }

    public function closures(): HasMany
    {
        return $this->hasMany(CashClosure::class);
    }
}
