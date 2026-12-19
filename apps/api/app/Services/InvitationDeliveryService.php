<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Password;

class InvitationDeliveryService
{
    public function __construct(
        private InvitationLinkSender $emailInvitations,
        private PhoneInvitationService $phoneInvitations,
    ) {}

    /** @return array{success: bool, throttled: bool, invitation_sent: bool, invitation_logged: bool, invitation_channel: string, manual_code?: string|null, message: string} */
    public function send(User $user): array
    {
        if ($user->email !== null) {
            $delivery = $this->emailInvitations->send($user);

            return [
                'success' => $delivery['success'],
                'throttled' => $delivery['broker_status'] === Password::RESET_THROTTLED,
                'invitation_sent' => $delivery['invitation_sent'],
                'invitation_logged' => $delivery['invitation_logged'],
                'invitation_channel' => 'email',
                'manual_code' => null,
                'message' => $delivery['message'],
            ];
        }

        return $this->phoneInvitations->send($user);
    }
}
