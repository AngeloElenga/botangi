<?php

namespace App\Payments;

use App\Models\SubscriptionPayment;
use App\Models\User;

interface SubscriptionPaymentGateway
{
    public function name(): string;

    /** @return array{transaction_id: ?string, payment_token: ?string, notify_token: ?string, payment_url: ?string, metadata: array<string, mixed>} */
    public function start(SubscriptionPayment $payment, User $user, string $phoneNumber): array;

    /** @return array<string, mixed> */
    public function status(SubscriptionPayment $payment): array;
}
