<?php

namespace App\Sms;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/** Simulation locale : consigne les messages dans laravel.log, sans envoi réseau. */
class FakeSmsGateway implements SmsGateway
{
    public function send(string $to, string $message): array
    {
        if (str_ends_with($to, '0000')) {
            return ['id' => null, 'status' => 'failed', 'error' => 'undeliverable'];
        }

        Log::info('[SMS simulé]', compact('to', 'message'));

        return ['id' => 'fake-'.Str::uuid(), 'status' => 'sent', 'error' => null];
    }
}
