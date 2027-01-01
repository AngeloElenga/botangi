<?php

namespace App\Providers;

use App\Payments\CinetPaySubscriptionPaymentGateway;
use App\Payments\FakeSchoolFeeGateway;
use App\Payments\FakeSubscriptionPaymentGateway;
use App\Payments\SchoolFeeGatewayInterface;
use App\Payments\SubscriptionPaymentGateway;
use App\Sms\FakeSmsGateway;
use App\Sms\SmsGateway;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(SmsGateway::class, function (): SmsGateway {
            $driver = config('services.sms.driver');

            if ($driver === 'fake' && app()->isProduction()) {
                throw new \RuntimeException('Le SMS simulé est interdit en production. Configurez un fournisseur SMS.');
            }

            return match ($driver) {
                'fake' => new FakeSmsGateway,
                default => throw new \RuntimeException("Fournisseur SMS inconnu : {$driver}"),
            };
        });

        $this->app->bind(SubscriptionPaymentGateway::class, function (): SubscriptionPaymentGateway {
            $driver = config('services.payment.driver');

            if ($driver === 'fake' && app()->isProduction()) {
                throw new \RuntimeException('Le paiement simulé est interdit en production. Configurez CinetPay.');
            }

            return match ($driver) {
                'fake' => new FakeSubscriptionPaymentGateway,
                'cinetpay' => app(CinetPaySubscriptionPaymentGateway::class),
                default => throw new \RuntimeException("Passerelle de paiement inconnue : {$driver}"),
            };
        });

        $this->app->bind(SchoolFeeGatewayInterface::class, function (): SchoolFeeGatewayInterface {
            $driver = config('services.school_fee_payment.driver', 'fake');
            if ($driver === 'fake' && app()->isProduction()) {
                throw new \RuntimeException('Le paiement scolaire simulé est interdit en production. Configurez un agrégateur de paiement.');
            }

            return match ($driver) {
                'fake' => new FakeSchoolFeeGateway,
                default => throw new \RuntimeException("Passerelle de paiement scolaire inconnue : {$driver}"),
            };
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        RateLimiter::for('login', function (Request $request): Limit {
            $email = Str::lower($request->string('email')->trim()->toString());

            return Limit::perMinute(5)->by($email.'|'.$request->ip());
        });

        RateLimiter::for('password-reset', function (Request $request): Limit {
            $email = Str::lower($request->string('email')->trim()->toString());

            return Limit::perMinute(5)->by($email.'|'.$request->ip());
        });

        RateLimiter::for('registration', function (Request $request): Limit {
            return Limit::perMinute(3)->by($request->ip());
        });

        ResetPassword::createUrlUsing(function (object $user, string $token): string {
            $query = http_build_query([
                'token' => $token,
                'email' => $user->getEmailForPasswordReset(),
            ]);

            return rtrim((string) config('services.frontend.url'), '/').'/reset-password?'.$query;
        });
    }
}
