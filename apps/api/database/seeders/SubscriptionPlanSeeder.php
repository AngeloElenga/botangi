<?php

namespace Database\Seeders;

use App\Models\SubscriptionPlan;
use Illuminate\Database\Seeder;

class SubscriptionPlanSeeder extends Seeder
{
    public function run(): void
    {
        SubscriptionPlan::query()->firstOrCreate(
            ['code' => 'decouverte'],
            [
                'name' => 'Découverte',
                'description' => 'Essai gratuit de 14 jours, sans carte bancaire.',
                'amount' => 0,
                'currency' => 'USD',
                'billing_interval' => 'yearly',
                'trial_days' => 14,
                'is_active' => true,
            ],
        );
    }
}
