<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Password;

class InvitationLinkSender
{
    /** @return array{success: bool, invitation_sent: bool, invitation_logged: bool, invitation_channel: string, message: string, broker_status: string} */
    public function send(User $user): array
    {
        $status = Password::sendResetLink(['email' => $user->email]);
        $success = $status === Password::RESET_LINK_SENT;
        $logged = $success && config('mail.default') === 'log';

        return [
            'success' => $success,
            'invitation_sent' => $success && ! $logged,
            'invitation_logged' => $logged,
            'invitation_channel' => 'email',
            'broker_status' => $status,
            'message' => match ($status) {
                Password::RESET_LINK_SENT => $logged
                    ? 'Compte préparé. Le lien de première connexion est consigné dans le journal local; aucun e-mail n’est envoyé en mode log.'
                    : 'Le lien de première connexion a été remis au service e-mail.',
                Password::RESET_THROTTLED => 'Un lien vient d’être généré récemment. Réessayez dans une minute.',
                default => 'Le lien de première connexion n’a pas pu être généré. Vérifiez l’adresse e-mail puis réessayez.',
            },
        ];
    }
}
