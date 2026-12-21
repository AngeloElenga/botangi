<?php

namespace Database\Factories;

use App\Models\Cashbox;
use App\Models\Establishment;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Cashbox>
 */
class CashboxFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'establishment_id' => Establishment::factory(),
            'name' => fake()->unique()->words(2, true),
            'channel' => 'especes',
            'currency' => 'USD',
            'status' => 'fermee',
            'opening_balance' => '0.00',
            'opened_at' => null,
            'closed_at' => null,
            'last_counted_balance' => null,
            'created_by_user_id' => null,
        ];
    }

    public function ouverte(): static
    {
        return $this->state([
            'status' => 'ouverte',
            'opened_at' => now(),
        ]);
    }
}
