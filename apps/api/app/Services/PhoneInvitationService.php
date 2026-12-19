<?php

namespace App\Services;

use App\Models\PhoneInvitationCode;
use App\Models\User;
use App\Sms\SmsGateway;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PhoneInvitationService
{
    private const CODE_TTL_MINUTES = 10;

    private const MAX_ATTEMPTS = 5;

    public function __construct(private SmsGateway $sms) {}

    public static function normalizePhone(string $phone): string
    {
        $normalized = preg_replace('/[^0-9+]/', '', trim($phone)) ?? '';

        if (preg_match('/^\+[1-9][0-9]{7,14}$/', $normalized) !== 1) {
            throw ValidationException::withMessages([
                'phone' => ['Saisissez un numéro international valide, par exemple +243812345678.'],
            ]);
        }

        return $normalized;
    }

    /** @return array{success: bool, throttled: bool, invitation_sent: bool, invitation_logged: bool, invitation_channel: string, manual_code?: string|null, message: string} */
    public function send(User $user): array
    {
        if (blank($user->phone)) {
            return $this->failed('Aucun téléphone n’est enregistré pour cet utilisateur.');
        }

        $limiterKey = 'invitation-sms:user:'.$user->getKey();

        if (RateLimiter::tooManyAttempts($limiterKey, 1)) {
            return [
                ...$this->failed('Un code vient d’être envoyé. Attendez une minute avant de le renvoyer.'),
                'throttled' => true,
            ];
        }

        $dailyCap = max(1, (int) config('services.sms.daily_cap', 500));

        if (RateLimiter::tooManyAttempts('botangi:sms:daily', $dailyCap)) {
            return $this->failed('La limite quotidienne des SMS de test est atteinte. Réessayez demain.');
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $phone = (string) $user->phone;

        PhoneInvitationCode::query()->updateOrCreate(
            ['user_id' => $user->getKey()],
            [
                'phone' => $phone,
                'code_hash' => $this->hash($code),
                'attempts' => 0,
                'expires_at' => now()->addMinutes(self::CODE_TTL_MINUTES),
            ],
        );

        $acceptUrl = rtrim((string) config('services.frontend.url'), '/').'/accept-invitation';

        try {
            $result = $this->sms->send(
                $phone,
                "BOTANGI : code d’invitation {$code}. Valable 10 minutes. Ouvrez {$acceptUrl}. Ne partagez pas ce code.",
            );
        } catch (\Throwable $exception) {
            report($exception);

            return $this->manualFallback($code, $limiterKey);
        }

        if ($result['status'] !== 'sent') {
            return $this->manualFallback($code, $limiterKey);
        }

        RateLimiter::hit($limiterKey, 60);
        RateLimiter::hit('botangi:sms:daily', 86400);

        $simulated = config('services.sms.driver') === 'fake';

        if ($simulated) {
            Log::info('[Invitation BOTANGI simulée]', ['user_id' => $user->getKey(), 'phone' => $phone]);
        }

        return [
            'success' => true,
            'throttled' => false,
            'invitation_sent' => ! $simulated,
            'invitation_logged' => $simulated,
            'invitation_channel' => 'sms',
            'manual_code' => null,
            'message' => $simulated
                ? 'SMS simulé : son code est écrit dans apps/api/storage/logs/laravel.log. Vous pouvez le lui remettre en personne.'
                : 'Le code d’invitation a été transmis au service SMS.',
        ];
    }

    public function accept(string $phone, string $code, string $password): void
    {
        $user = User::query()
            ->where('phone', $phone)
            ->where('requires_password_setup', true)
            ->where('is_active', true)
            ->first();

        if ($user === null) {
            $this->invalidCode();
        }

        $record = PhoneInvitationCode::query()->where('user_id', $user->getKey())->first();

        if ($record === null || $record->phone !== $phone || $record->expires_at->isPast()) {
            PhoneInvitationCode::query()->where('user_id', $user->getKey())->delete();
            $this->invalidCode('Ce code est invalide ou expiré. Demandez-en un nouveau.');
        }

        if ($record->attempts >= self::MAX_ATTEMPTS) {
            $record->delete();
            $this->invalidCode('Trop d’essais. Demandez un nouveau code.');
        }

        if (! hash_equals($record->code_hash, $this->hash($code))) {
            $record->increment('attempts');
            $this->invalidCode('Le code saisi est incorrect.');
        }

        DB::transaction(function () use ($user, $record, $password): void {
            $lockedUser = User::query()->lockForUpdate()->findOrFail($user->getKey());
            $lockedRecord = PhoneInvitationCode::query()->lockForUpdate()->find($record->getKey());

            if ($lockedRecord === null || $lockedRecord->expires_at->isPast()) {
                $this->invalidCode('Ce code est invalide ou expiré. Demandez-en un nouveau.');
            }

            $lockedUser->forceFill([
                'password' => $password,
                'phone_verified_at' => now(),
                'requires_password_setup' => false,
                'remember_token' => Str::random(60),
            ])->save();

            $lockedRecord->delete();
        });
    }

    private function hash(string $code): string
    {
        return hash_hmac('sha256', $code, (string) config('app.key'));
    }

    private function failed(string $message): array
    {
        return [
            'success' => false,
            'throttled' => false,
            'invitation_sent' => false,
            'invitation_logged' => false,
            'invitation_channel' => 'sms',
            'manual_code' => null,
            'message' => $message,
        ];
    }

    /** @return array{success: bool, throttled: bool, invitation_sent: bool, invitation_logged: bool, invitation_channel: string, manual_code: string, message: string} */
    private function manualFallback(string $code, string $limiterKey): array
    {
        RateLimiter::hit($limiterKey, 60);

        return [
            'success' => true,
            'throttled' => false,
            'invitation_sent' => false,
            'invitation_logged' => false,
            'invitation_channel' => 'manual',
            'manual_code' => $code,
            'message' => 'Le SMS n’a pas abouti. Remettez ce code à l’agent en personne; il expire dans 10 minutes.',
        ];
    }

    private function invalidCode(string $message = 'Aucune invitation en attente ne correspond à ces informations.'): never
    {
        throw ValidationException::withMessages(['code' => [$message]]);
    }
}
