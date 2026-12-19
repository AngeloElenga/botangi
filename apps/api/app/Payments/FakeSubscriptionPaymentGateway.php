<?php

namespace App\Payments;

use App\Models\SubscriptionPayment;
use App\Models\User;
use Illuminate\Support\Str;

/** Paiement local : aucun argent réel et aucune requête vers un fournisseur. */
class FakeSubscriptionPaymentGateway implements SubscriptionPaymentGateway
{
    public function name(): string
    {
        return 'fake';
    }

    public function start(SubscriptionPayment $payment, User $user, string $phoneNumber): array
    {
        return [
            'transaction_id' => 'FAKE-'.Str::upper(Str::random(12)),
            'payment_token' => null,
            'notify_token' => null,
            'payment_url' => null,
            'metadata' => ['mode' => 'simulation'],
        ];
    }

    public function status(SubscriptionPayment $payment): array
    {
        return [
            'merchant_transaction_id' => $payment->merchant_transaction_id,
            'status' => strtoupper($payment->status),
            'amount' => $payment->provider_amount,
            'currency' => $payment->provider_currency,
            'transaction_id' => $payment->provider_transaction_id,
        ];
    }
}
