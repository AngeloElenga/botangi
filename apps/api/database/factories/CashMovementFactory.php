<?php

namespace Database\Factories;

use App\Models\Cashbox;
use App\Models\CashMovement;
use App\Models\Establishment;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CashMovement>
 */
class CashMovementFactory extends Factory
{
    public function configure(): static
    {
        return $this->afterMaking(function (CashMovement $movement): void {
            $movement->establishment_id = Cashbox::query()->whereKey($movement->cashbox_id)->value('establishment_id');
        });
    }

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'establishment_id' => Establishment::factory(),
            'cashbox_id' => Cashbox::factory(),
            'direction' => 'entree',
            'amount' => fake()->randomFloat(2, 1, 1000),
            'label' => fake()->sentence(4),
            'source' => 'ajustement',
            'source_ref' => null,
            'student_fee_payment_id' => null,
            'recorded_by_user_id' => null,
            'status' => 'valide',
            'occurred_at' => now(),
        ];
    }

    public function forCashbox(Cashbox $cashbox): static
    {
        return $this->state([
            'establishment_id' => $cashbox->establishment_id,
            'cashbox_id' => $cashbox->getKey(),
        ]);
    }
}
