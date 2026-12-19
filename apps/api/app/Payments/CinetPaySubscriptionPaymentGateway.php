<?php

namespace App\Payments;

use App\Models\SubscriptionPayment;
use App\Models\User;
use App\Services\CinetPayService;

class CinetPaySubscriptionPaymentGateway implements SubscriptionPaymentGateway
{
    public function __construct(private CinetPayService $cinetPay) {}

    public function name(): string
    {
        return 'cinetpay';
    }

    public function start(SubscriptionPayment $payment, User $user, string $phoneNumber): array
    {
        $response = $this->cinetPay->initialize($payment, $user, $phoneNumber);

        return [
            'transaction_id' => $response['transaction_id'] ?? null,
            'payment_token' => $response['payment_token'] ?? null,
            'notify_token' => $response['notify_token'] ?? null,
            'payment_url' => $response['payment_url'] ?? null,
            'metadata' => [
                'code' => $response['code'] ?? null,
                'status' => $response['status'] ?? null,
            ],
        ];
    }

    public function status(SubscriptionPayment $payment): array
    {
        return $this->cinetPay->status($payment->merchant_transaction_id);
    }
}
