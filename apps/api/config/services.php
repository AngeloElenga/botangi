<?php

return [

    'frontend' => [
        'url' => env('FRONTEND_URL', 'http://localhost:3000'),
    ],

    'payment' => [
        'driver' => env('PAYMENT_GATEWAY', 'fake'),
    ],

    'school_fee_payment' => [
        'driver' => env('SCHOOL_FEE_PAYMENT_GATEWAY', 'fake'),
    ],

    'sms' => [
        'driver' => env('SMS_DRIVER', 'fake'),
        'daily_cap' => (int) env('SMS_DAILY_CAP', 500),
    ],

    'cinetpay' => [
        'api_url' => env('CINETPAY_API_URL', 'https://api.cinetpay.net'),
        'api_key' => env('CINETPAY_API_KEY'),
        'api_password' => env('CINETPAY_API_PASSWORD'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
