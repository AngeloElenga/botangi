<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['code', 'name', 'description', 'amount', 'currency', 'billing_interval', 'trial_days', 'is_active'])]
class SubscriptionPlan extends Model
{
    public function subscriptions(): HasMany
    {
        return $this->hasMany(EstablishmentSubscription::class);
    }

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'trial_days' => 'integer',
            'is_active' => 'boolean',
        ];
    }
}
