<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'establishment_subscription_id',
    'provider',
    'merchant_transaction_id',
    'provider_transaction_id',
    'provider_payment_token',
    'notify_token_hash',
    'status',
    'amount_original',
    'currency_original',
    'amount_settled',
    'currency_settled',
    'billing_interval',
    'exchange_rate',
    'exchange_rate_date',
    'exchange_rate_scope',
    'provider_amount',
    'provider_currency',
    'checkout_url',
    'provider_metadata',
    'paid_at',
])]
class SubscriptionPayment extends Model
{
    protected function casts(): array
    {
        return [
            'amount_original' => 'decimal:2',
            'amount_settled' => 'decimal:2',
            'exchange_rate' => 'decimal:6',
            'exchange_rate_date' => 'date',
            'provider_amount' => 'integer',
            'provider_metadata' => 'array',
            'paid_at' => 'datetime',
        ];
    }

    public function subscription(): BelongsTo
    {
        return $this->belongsTo(EstablishmentSubscription::class, 'establishment_subscription_id');
    }
}
