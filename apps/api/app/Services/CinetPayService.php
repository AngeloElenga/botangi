<?php

namespace App\Services;

use App\Models\SubscriptionPayment;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class CinetPayService
{
    /** @return array<string, mixed> */
    public function initialize(SubscriptionPayment $payment, User $user, string $phoneNumber): array
    {
        $nameParts = preg_split('/\s+/', trim($user->name), 2) ?: [];
        $firstName = $nameParts[0] ?? '';
        $lastName = $nameParts[1] ?? $firstName;

        if (mb_strlen($firstName) < 2 || mb_strlen($lastName) < 2) {
            throw new RuntimeException('Le nom du responsable doit contenir au moins deux caractères.');
        }

        $payload = [
            'currency' => $payment->provider_currency,
            'merchant_transaction_id' => $payment->merchant_transaction_id,
            'amount' => $payment->provider_amount,
            'lang' => 'fr',
            'designation' => 'Abonnement BOTANGI',
            'client_email' => $user->email,
            'client_first_name' => $firstName,
            'client_last_name' => $lastName,
            'client_phone_number' => $phoneNumber,
            'success_url' => rtrim((string) config('services.frontend.url'), '/').'/organization/billing?payment=return',
            'failed_url' => rtrim((string) config('services.frontend.url'), '/').'/organization/billing?payment=return',
            'notify_url' => rtrim((string) config('app.url'), '/').'/api/v1/webhooks/cinetpay',
            'channel' => 'PUSH',
        ];

        return $this->withToken(function (string $token, string $baseUrl) use ($payload): array {
            $response = Http::acceptJson()
                ->withToken($token)
                ->timeout(30)
                ->post($baseUrl.'/v1/payment', $payload)
                ->throw()
                ->json();

            $paymentUrl = is_array($response) ? ($response['payment_url'] ?? null) : null;
            $paymentUrlParts = is_string($paymentUrl) ? parse_url($paymentUrl) : false;
            $paymentHost = is_array($paymentUrlParts) ? strtolower((string) ($paymentUrlParts['host'] ?? '')) : '';

            if (! is_array($response)
                || ! is_string($paymentUrl)
                || ! is_array($paymentUrlParts)
                || ($paymentUrlParts['scheme'] ?? null) !== 'https'
                || preg_match('/(^|\.)cinetpay\.(net|co)$/', $paymentHost) !== 1) {
                throw new RuntimeException('CinetPay n’a pas retourné de lien de paiement exploitable.');
            }

            return $response;
        });
    }

    /** @return array<string, mixed> */
    public function status(string $merchantTransactionId): array
    {
        return $this->withToken(function (string $token, string $baseUrl) use ($merchantTransactionId): array {
            $response = Http::acceptJson()
                ->withToken($token)
                ->timeout(30)
                ->get($baseUrl.'/v1/payment/'.rawurlencode($merchantTransactionId))
                ->throw()
                ->json();

            if (! is_array($response)) {
                throw new RuntimeException('CinetPay a retourné une réponse de statut invalide.');
            }

            return $response;
        });
    }

    /** @return array{0: string, 1: string} */
    private function credentials(): array
    {
        $apiKey = (string) config('services.cinetpay.api_key');
        $apiPassword = (string) config('services.cinetpay.api_password');

        if ($apiKey === '' || $apiPassword === '') {
            throw new RuntimeException('Les identifiants CinetPay ne sont pas configurés.');
        }

        return [$apiKey, $apiPassword];
    }

    /** @param  callable(string, string): array<string, mixed>  $callback
     * @return array<string, mixed>
     */
    private function withToken(callable $callback): array
    {
        [$apiKey, $apiPassword] = $this->credentials();
        $baseUrl = rtrim((string) config('services.cinetpay.api_url'), '/');
        $cacheKey = 'cinetpay.token.'.hash('sha256', $apiKey);
        $token = Cache::remember($cacheKey, now()->addHours(23), function () use ($apiKey, $apiPassword, $baseUrl): string {
            $response = Http::acceptJson()
                ->timeout(30)
                ->post($baseUrl.'/v1/oauth/login', [
                    'api_key' => $apiKey,
                    'api_password' => $apiPassword,
                ])
                ->throw()
                ->json();

            $token = is_array($response) ? ($response['access_token'] ?? null) : null;

            if (! is_string($token) || $token === '') {
                throw new RuntimeException('CinetPay n’a pas fourni de jeton d’accès.');
            }

            return $token;
        });

        return $callback($token, $baseUrl);
    }
}
