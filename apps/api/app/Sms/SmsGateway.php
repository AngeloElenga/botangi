<?php

namespace App\Sms;

interface SmsGateway
{
    /** @return array{id: ?string, status: 'sent'|'failed', error: ?string} */
    public function send(string $to, string $message): array;
}
